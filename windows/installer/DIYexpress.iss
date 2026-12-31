[Setup]
AppId=DIYexpress.Windows
AppName=DIYexpress
AppPublisher=mdmarinato
AppPublisherURL=https://github.com/mdmarinato/DIYexpress
AppVersion=4.0.2.5
VersionInfoVersion=4.0.2.5
AppVerName=DIYexpress 4.0.2 R5
AppMutex=Local\DIYexpress.QuoteLauncher.402
MinVersion=10.0
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
PrivilegesRequired=lowest
DefaultDirName={localappdata}\Programs\DIYexpress
DisableDirPage=yes
DisableProgramGroupPage=yes
UsePreviousTasks=no
CloseApplications=no
RestartApplications=no
UninstallDisplayIcon={app}\DIYexpress.exe
WizardStyle=modern
SetupIconFile=..\..\dist\setup.ico
OutputDir=..\..\dist
OutputBaseFilename=DIYexpress-4.0.2-R5-Setup-x64
Compression=none

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"
Name: "brazilianportuguese"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"
Name: "spanish"; MessagesFile: "compiler:Languages\Spanish.isl"

[CustomMessages]
english.SignIn=Start DIYexpress when I sign in to Windows
brazilianportuguese.SignIn=Iniciar o DIYexpress quando eu entrar no Windows
spanish.SignIn=Iniciar DIYexpress al iniciar sesión en Windows

[Tasks]
Name: "startup"; Description: "{cm:SignIn}"; Flags: unchecked

[Files]
Source: "..\..\dist\DIYexpress-4.0.2-R5-Portable-x64.exe"; DestDir: "{app}"; DestName: "DIYexpress.exe"; Flags: ignoreversion

[Icons]
Name: "{userdesktop}\DIYexpress"; Filename: "{app}\DIYexpress.exe"; WorkingDir: "{app}"
Name: "{userprograms}\DIYexpress"; Filename: "{app}\DIYexpress.exe"; WorkingDir: "{app}"
Name: "{userstartup}\DIYexpress"; Filename: "{app}\DIYexpress.exe"; WorkingDir: "{app}"; Tasks: startup

[InstallDelete]
Type: files; Name: "{userstartup}\DIYexpress.lnk"; Check: DisableOwnedStartup

[Code]
function DisableOwnedStartup(): Boolean;
var
  Link: String;
  Shell, Shortcut: Variant;
begin
  Result := False;
  Link := ExpandConstant('{userstartup}\DIYexpress.lnk');
  if WizardIsTaskSelected('startup') or not FileExists(Link) then Exit;
  Shell := CreateOleObject('WScript.Shell');
  Shortcut := Shell.CreateShortcut(Link);
  Result := CompareText(Shortcut.TargetPath, ExpandConstant('{app}\DIYexpress.exe')) = 0;
end;
