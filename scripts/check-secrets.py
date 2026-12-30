#!/usr/bin/env python3
"""Small, offline, high-confidence secret guard for the Git index/new commits.

It reports rule identifiers and locations, never matching text. It is not a
complete secret scanner, vulnerability database, or branch protection.
"""
import argparse
import json
import os
from pathlib import Path
import re
import subprocess
import sys

MAX_BLOBS = 20000
MAX_BLOB_BYTES = 2 * 1024 * 1024
MAX_TOTAL_BYTES = 128 * 1024 * 1024
MAX_COMMITS = 50
MAX_FINDINGS = 100

RULES = (
    ('private_key_header', re.compile(rb'-----BEGIN (?:RSA |EC |DSA |OPENSSH |ENCRYPTED )?PRIVATE KEY-----')),
    ('github_token', re.compile(rb'(?<![A-Za-z0-9_])(?:gh[pousr]_[A-Za-z0-9]{36,255}|github_pat_[A-Za-z0-9_]{60,255})(?![A-Za-z0-9_])')),
    ('aws_access_key_id', re.compile(rb'(?<![A-Z0-9])(?:AKIA|ASIA)[A-Z0-9]{16}(?![A-Z0-9])')),
    ('slack_token', re.compile(rb'(?<![A-Za-z0-9-])xox[baprs]-[A-Za-z0-9-]{20,150}(?![A-Za-z0-9-])')),
    ('stripe_live_key', re.compile(rb'(?<![A-Za-z0-9_])(?:sk|rk)_live_[A-Za-z0-9]{24,255}(?![A-Za-z0-9])')),
    ('openai_project_key', re.compile(rb'(?<![A-Za-z0-9-])sk-proj-[A-Za-z0-9_-]{25,255}(?![A-Za-z0-9_-])')),
)
OID = re.compile(rb'[a-f0-9]{40}|[a-f0-9]{64}')
BASE = re.compile(r'[a-fA-F0-9]{40}|[a-fA-F0-9]{64}')
ENV_EXAMPLES = {'.env.example','.env.sample','.env.template','.env.dist'}
GIT_ENV = {**os.environ,'GIT_NO_LAZY_FETCH':'1','GIT_TERMINAL_PROMPT':'0'}


class ScanError(ValueError):
    pass


def require(ok, message):
    if not ok:
        raise ScanError(message)


def git(root, *args, input=None):
    try:
        return subprocess.run(['git','-C',str(root),*args], input=input,
                              stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                              check=True, timeout=45,env=GIT_ENV).stdout
    except (OSError,subprocess.SubprocessError) as exc:
        raise ScanError('Git object inspection failed.') from exc


def env_path(path):
    basename=path.rsplit(b'/',1)[-1].lower()
    return (basename==b'.env' or basename.startswith(b'.env.')) and basename.decode('ascii','replace') not in ENV_EXAMPLES


def display_path(path):
    # Git paths may contain controls or even secret-looking text. JSON escapes
    # controls; omit credentials that were embedded directly in a filename.
    if any(pattern.search(path) for _,pattern in RULES):
        return '<redacted-path>'
    return os.fsdecode(path).encode('utf-8','replace').decode('utf-8')


def collect(root, base):
    """Gather index entries and optionally snapshots of the bounded new commits."""
    entries={}
    path_findings={}
    skipped_special=0
    commits=[]
    range_status='not_requested'
    def add(mode,oid,path,where):
        nonlocal skipped_special
        if env_path(path):
            path_findings.setdefault(path,where)
        if mode not in (b'100644',b'100755'):
            skipped_special+=1
            return
        require(OID.fullmatch(oid),'Invalid Git object identifier.')
        # Intent-to-add entries may use a null object; the index contains no bytes.
        if set(oid)=={48}:
            skipped_special+=1
            return
        if oid not in entries:
            require(len(entries)<MAX_BLOBS,'Git object count exceeds the scan limit.')
            entries[oid]=(path,where)
    for entry in git(root,'ls-files','--stage','-z').split(b'\0'):
        if not entry: continue
        metadata,path=entry.split(b'\t',1)
        mode,oid,stage=metadata.split()
        require(stage==b'0','Resolve index conflicts before scanning.')
        add(mode,oid,path,'index')
    if base is not None:
        require(BASE.fullmatch(base),'Base must be a full hexadecimal Git commit SHA.')
        if set(base)=={'0'}:
            range_status='first_push_no_base'
        else:
            # Never turn a missing predecessor into a false claim of historical coverage.
            git(root,'cat-file','-e',base+'^{commit}')
            commits=git(root,'rev-list','--max-count='+str(MAX_COMMITS+1),base+'..HEAD').splitlines()
            require(len(commits)<=MAX_COMMITS,'Commit range exceeds the scan limit; review a smaller range.')
            range_status='scanned'
            for commit in commits:
                require(OID.fullmatch(commit),'Invalid Git commit identifier.')
                where=commit.decode('ascii')
                for entry in git(root,'ls-tree','-r','-z',where).split(b'\0'):
                    if not entry: continue
                    metadata,path=entry.split(b'\t',1)
                    mode,kind,oid=metadata.split()
                    if kind!=b'blob':
                        skipped_special+=1
                        continue
                    add(mode,oid,path,where)
    return entries,path_findings,skipped_special,len(commits),range_status


def scan(root, base=None):
    entries,paths,skipped_special,commit_count,range_status=collect(root,base)
    findings=[]
    finding_count=0
    def finding(rule,path,where,line=None):
        nonlocal finding_count
        finding_count+=1
        if len(findings)<MAX_FINDINGS:
            record={'rule':rule,'path':display_path(path),'location':where}
            if line is not None: record['line']=line
            findings.append(record)
    for path,where in paths.items():
        finding('tracked_environment_file',path,where)
    total=0
    skipped_binary=0
    skipped_large=0
    scanned=0
    if entries:
        metadata=git(root,'cat-file','--batch-check',input=b''.join(o+b'\n' for o in entries)).splitlines()
        require(len(metadata)==len(entries),'Git object inventory is incomplete.')
        selected=[]
        for expected,row in zip(entries,metadata):
            fields=row.split()
            require(len(fields)==3 and fields[0]==expected and fields[1]==b'blob' and fields[2].isdigit(),
                    'Git blob inspection failed.')
            size=int(fields[2])
            if size>MAX_BLOB_BYTES:
                skipped_large+=1
                continue
            total+=size
            require(total<=MAX_TOTAL_BYTES,'Total Git blob size exceeds the scan limit.')
            selected.append((expected,size))
        # Stream each bounded blob; do not save content or print matched text.
        with subprocess.Popen(['git','-C',str(root),'cat-file','--batch'],stdin=subprocess.PIPE,
                              stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,env=GIT_ENV) as process:
            try:
                for oid,size in selected:
                    process.stdin.write(oid+b'\n');process.stdin.flush()
                    header=process.stdout.readline().split()
                    require(header==[oid,b'blob',str(size).encode()],'Git blob response mismatch.')
                    data=process.stdout.read(size)
                    require(len(data)==size and process.stdout.read(1)==b'\n','Git blob response incomplete.')
                    if b'\0' in data:
                        skipped_binary+=1
                        continue
                    scanned+=1
                    path,where=entries[oid]
                    for rule,pattern in RULES:
                        match=pattern.search(data)
                        if match:
                            finding(rule,path,where,data.count(b'\n',0,match.start())+1)
            finally:
                process.stdin.close()
            require(process.wait(timeout=45)==0,'Git blob stream failed.')
    return {'format':'template-secret-guard','version':1,'scope':'index_and_optional_new_commits',
            'range_status':range_status,'commits_scanned':commit_count,'text_blobs_scanned':scanned,
            'skipped_binary':skipped_binary,'skipped_large':skipped_large,'skipped_special':skipped_special,
            'finding_count':finding_count,'findings':findings,
            'findings_truncated':finding_count>MAX_FINDINGS,
            'coverage_incomplete':bool(skipped_binary or skipped_large or skipped_special or range_status!='scanned'),
            'network_used':False,'complete_security_audit':False}


def main(argv=None):
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--base',help='Optional full base commit SHA; inspect up to 50 new commits.')
    args=parser.parse_args(argv)
    try:
        root=Path(os.fsdecode(git(Path.cwd(),'rev-parse','--show-toplevel')).strip())
        result=scan(root,args.base)
        print(json.dumps(result,ensure_ascii=True,sort_keys=True))
        return 1 if result['finding_count'] else 0
    except (ScanError,OSError,subprocess.SubprocessError,ValueError):
        # Never relay Git stderr, paths, blob data or raw arguments.
        print(json.dumps({'format':'template-secret-guard','version':1,'error':'scan_unavailable',
                          'message':'Local scan incomplete; inspect Git state and documented scan limits.',
                          'complete_security_audit':False}))
        return 2


if __name__=='__main__':
    sys.exit(main())
