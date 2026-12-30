"""Fictitious staged secrets, never real credentials or network calls."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

SCRIPT=Path(__file__).resolve().parents[1]/'scripts/check-secrets.py'
# Deliberately synthetic matches; split prefixes so the test source does not
# itself contain a contiguous credential-shaped value.
GH=b'gh' + b'p_' + b'X'*36
AWS=b'AK' + b'IA' + b'Z'*16
KEY=b'-----BEGIN ' + b'OPENSSH PRIVATE KEY-----'
STRIPE=b'sk_' + b'live_' + b'A'*24


class SecretCheckTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root=Path(self.tmp.name)
        self.git('init','-q')
        self.git('config','user.name','Synthetic fixture')
        self.git('config','user.email','fixture@example.invalid')
        self.git('config','commit.gpgsign','false')

    def git(self,*args):
        return subprocess.check_output(['git','-C',str(self.root),*args],stderr=subprocess.DEVNULL).strip()

    def put(self,name,data,stage=True):
        path=self.root/name
        path.parent.mkdir(parents=True,exist_ok=True)
        path.write_bytes(data)
        if stage:self.git('add','--',name)

    def run_check(self,*args,code=0):
        p=subprocess.run([sys.executable,str(SCRIPT),*args],cwd=self.root,
                         capture_output=True,timeout=15)
        self.assertEqual(p.returncode,code,'Unexpected secret-guard exit status')
        self.assertEqual(p.stderr,b'')
        for secret in (GH,AWS,KEY,STRIPE):
            self.assertFalse(secret in p.stdout,'Credential-shaped fixture leaked to output')
        return json.loads(p.stdout)

    def test_scans_index_not_worktree_or_untracked(self):
        self.put('README.md',b'Clean')
        self.put('untracked.txt',GH,stage=False)
        self.put('README.md',GH,stage=False)
        result=self.run_check()
        self.assertEqual(result['finding_count'],0)
        self.assertEqual(result['text_blobs_scanned'],1)
        self.assertTrue(result['coverage_incomplete'])
        self.assertFalse(result['network_used'])
        self.git('add','README.md')
        self.put('README.md',b'Clean again',stage=False)
        result=self.run_check(code=1)
        self.assertEqual(result['findings'],[{'rule':'github_token','path':'README.md','location':'index','line':1}])

    def test_high_confidence_rules_and_environment_path(self):
        self.put('src/a.txt',b'line one\n'+AWS+b'\n'+KEY+b'\n'+STRIPE+b'\n')
        self.put('.env.production',b'VALUE=example')
        self.put('.env.example',b'EXAMPLE=replace_me')
        result=self.run_check(code=1)
        self.assertEqual({f['rule'] for f in result['findings']},
                         {'aws_access_key_id','private_key_header','stripe_live_key','tracked_environment_file'})
        self.assertEqual(next(f['line'] for f in result['findings'] if f['rule']=='aws_access_key_id'),2)
        self.assertEqual(next(f['path'] for f in result['findings'] if f['rule']=='tracked_environment_file'),'.env.production')
        self.assertFalse(any(f['path']=='.env.example' for f in result['findings']))

    def test_commit_range_detects_added_then_removed_secret(self):
        self.put('README.md',b'Clean')
        self.git('commit','-qm','Initial fixture')
        base=self.git('rev-parse','HEAD').decode()
        self.put('scratch.txt',GH)
        self.git('commit','-qm','Synthetic match')
        bad=self.git('rev-parse','HEAD').decode()
        self.git('rm','scratch.txt')
        self.git('commit','-qm','Remove synthetic match')
        self.assertEqual(self.run_check()['finding_count'],0)
        result=self.run_check('--base',base,code=1)
        self.assertEqual(result['commits_scanned'],2)
        self.assertEqual(result['range_status'],'scanned')
        self.assertEqual(result['findings'],[{'rule':'github_token','path':'scratch.txt','location':bad,'line':1}])
        zero=self.run_check('--base','0'*40)
        self.assertEqual(zero['range_status'],'first_push_no_base')
        self.assertTrue(zero['coverage_incomplete'])

    def test_bad_base_and_unsupported_blob_are_not_complete(self):
        self.put('binary.bin',b'\0'+GH)
        self.put('large.txt',b'x'*(2*1024*1024+1))
        self.put('README.md',b'Clean')
        result=self.run_check()
        self.assertEqual(result['skipped_binary'],1)
        self.assertEqual(result['skipped_large'],1)
        self.assertTrue(result['coverage_incomplete'])
        self.assertFalse(result['complete_security_audit'])
        for arg in ('HEAD','a'*40,'--'):
            if arg=='--': continue
            self.assertEqual(self.run_check('--base',arg,code=2)['error'],'scan_unavailable')

    def test_redacts_filename_and_does_not_follow_symlink(self):
        self.put(GH.decode()+'.txt',GH)
        outside=self.root/'outside-untracked'
        outside.write_bytes(STRIPE)
        (self.root/'linked').symlink_to(outside)
        self.git('add','linked')
        result=self.run_check(code=1)
        self.assertEqual(result['findings'][0]['path'],'<redacted-path>')
        self.assertEqual(result['skipped_special'],1)
        self.assertEqual(result['finding_count'],1)


if __name__=='__main__':
    unittest.main()
