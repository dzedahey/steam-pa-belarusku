; ===========================================================================
;  «Steam па-беларуску by Dzed Ahey» - усталёўшчык плагіна для Millennium.
;
;  Збіраць уручную не трэба: «Собрать плагин.bat» сам выклікае
;  Inno Setup (ISCC.exe) і кладзе гатовы архіў з усталёўшчыкам у build\github.
;  Калі трэба сабраць асобна - адкрыць гэты файл у Inno Setup і Ctrl+F9
;  (плагін build\plugin\by.dzedahey.steam-be.star павінен быць ужо сабраны).
;
;  Што робіць усталёўшчык:
;    - знаходзіць папку Steam і папку Millennium (<Steam>\millennium);
;    - калі Millennium няма — прапануе спампаваць афіцыйны ўсталёўшчык Millennium
;      (github.com/SteamClientHomebrew/Installer, зафіксаваны выпуск), правярае
;      SHA-256 і лічбавы подпіс (SignPath) і запускае; інакш нічога не запускае;
;    - запамінае выбар аўтаабнаўлення (%LOCALAPPDATA%\SteamBE\settings.txt карыстальніка);
;    - пры выдаленні па жаданні запускае ўсталёўшчык Millennium для яго выдалення.
;    - кладзе файл плагіна ў <Millennium>\plugins;
;    - пры першай усталёўцы дадае плагін у plugins.enabledPlugins з рэзервовай копіяй;
;    - пры абнаўленні пакідае стан плагіна ў Millennium без змен;
;    - пры выдаленні сцірае файл плагіна.
;  Steam падчас усталявання павінен быць закрыты: ён перазапісвае налады
;  Millennium пры выхадзе.
; ===========================================================================

#ifndef AppVersion
  #define AppVersion "0.8.8"
#endif
#ifndef StarFile
  #define StarFile SourcePath + "..\..\build\plugin\by.dzedahey.steam-be.star"
#endif
#ifndef OutDir
  #define OutDir SourcePath + "..\..\build\release"
#endif
#ifndef OutName
  #define OutName "Steam_pa-belarusku_v" + AppVersion
#endif

#define AppName      "Steam па-беларуску by Dzed Ahey"
#define AppPublisher "Dzed Ahey"
#define PluginId     "by.dzedahey.steam-be"
#define SettingsHash GetSHA256OfFile(SourcePath + "settings.ps1")

; Зборшчык чытае millennium_pin.json. Абнаўленне фіксаванай версіі патрабуе асобнага пацвярджэння.
#ifndef MillUrl
  #define MillUrl "https://github.com/SteamClientHomebrew/Installer/releases/download/v1.12.1/MillenniumInstaller-Windows.exe"
#endif
#ifndef MillSha256
  #define MillSha256 "1a3baf49f20c321bdcc9421f5b7aab8c1e8a33792c93086463d148b502c1be3d"
#endif
#ifndef MillThumbprint
  #define MillThumbprint "CA42C95372DD0D8A4213149D300CD750CDCD8572"
#endif
#ifndef MillSize
  #define MillSize "3512688"
#endif
#if !FileExists(StarFile)
  #error Не знойдзены build\plugin\by.dzedahey.steam-be.star. Спачатку запусці «Собрать плагин.bat».
#endif

[Setup]
AppId={{6B0E8C3A-2D51-4C7F-9A1E-DA2E5D1A4E79}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher={#AppPublisher}
AppPublisherURL=https://t.me/Dzed_Ahey
AppCopyright=© Dzed Ahey
VersionInfoVersion={#AppVersion}
VersionInfoCopyright=© Dzed Ahey
VersionInfoDescription={#AppName} - пераклад Steam
OutputDir={#OutDir}
OutputBaseFilename={#OutName}
DefaultDirName={code:GetDefaultDir}
AppendDefaultDirName=no
DirExistsWarning=no
UsePreviousAppDir=yes
DisableProgramGroupPage=yes
; Звычайны запуск без павышэння правоў. Для абароненай папкі можна выбраць усталяванне для ўсіх.
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
UsePreviousPrivileges=yes
DisableDirPage=no
; Стары журнал утрымлівае каманду рэкурсіўнага выдалення be_dump.
UninstallLogMode=overwrite
UninstallFilesDir={app}\_pa-belarusku-steam
UninstallDisplayName={#AppName}
WizardStyle=modern
Compression=lzma2/max
SolidCompression=yes
CloseApplications=no

[Languages]
Name: "be"; MessagesFile: "Belarusian.isl"; InfoBeforeFile: "info_be.txt"
Name: "ru"; MessagesFile: "compiler:Languages\Russian.isl"; InfoBeforeFile: "info_ru.txt"

[CustomMessages]
be.SelectSteam=Выберыце папку, у якую ўсталяваны Steam (там ляжыць файл steam.exe).
ru.SelectSteam=Выберите папку, в которую установлен Steam (там лежит файл steam.exe).
be.NotSteamDir=У выбранай папцы не знойдзены Steam (няма файла steam.exe).%n%nВыберыце папку, у якую ўсталяваны Steam, напрыклад:%nC:\Program Files (x86)\Steam
ru.NotSteamDir=В выбранной папке не найден Steam (нет файла steam.exe).%n%nВыберите папку, в которую установлен Steam, например:%nC:\Program Files (x86)\Steam
be.AskMillTitle=Не знойдзены Millennium
be.AskMillennium=Millennium — праграма, праз якую працуе пераклад. Усталёўшчык можа спампаваць афіцыйны ўсталёўшчык Millennium з GitHub (github.com/SteamClientHomebrew/Installer), праверыць яго кантрольную суму і лічбавы подпіс і запусціць. Файл захаваецца ў часовую папку і будзе выдалены адразу пасля ўсталявання.
be.AskMillYes=Так, усталяваць Millennium%nСпампаваць яго ўсталёўшчык у часовую папку і запусціць
be.AskMillNo=Не, толькі пераклад%nMillennium вы ўсталюеце самі
be.BtnYes=Так
be.BtnNo=Не
be.BtnCancel=Скасаваць
ru.AskMillTitle=Не найден Millennium
ru.AskMillennium=Millennium — программа, через которую работает перевод. Установщик может скачать официальный установщик Millennium с GitHub (github.com/SteamClientHomebrew/Installer), проверить его контрольную сумму и цифровую подпись и запустить. Файл сохранится во временную папку и будет удалён сразу после установки.
ru.AskMillYes=Да, установить Millennium%nСкачать его установщик во временную папку и запустить
ru.AskMillNo=Нет, только перевод%nMillennium вы установите сами
ru.BtnYes=Да
ru.BtnNo=Нет
ru.BtnCancel=Отмена
be.MillDownloadFail=Не ўдалося спампаваць усталёўшчык Millennium:%n%1%n%nПраверце злучэнне з інтэрнэтам і паспрабуйце зноў або ўсталюйце Millennium самі з сайта https://steambrew.app
ru.MillDownloadFail=Не удалось скачать установщик Millennium:%n%1%n%nПроверьте подключение к интернету и попробуйте снова или установите Millennium сами с сайта https://steambrew.app
be.MillBadSig=Спампаваны ўсталёўшчык Millennium не прайшоў праверку (кантрольная сума або лічбавы подпіс), таму ён НЕ запушчаны.%n%nУсталюйце Millennium самі з афіцыйнага сайта https://steambrew.app і запусціце гэты ўсталёўшчык зноў.
ru.MillBadSig=Скачанный установщик Millennium не прошёл проверку (контрольная сумма или цифровая подпись), поэтому он НЕ запущен.%n%nУстановите Millennium сами с официального сайта https://steambrew.app и запустите этот установщик снова.
be.MillRun=Зараз адкрыецца ўсталёўшчык Millennium. Прайдзіце ўсе яго крокі і закрыйце яго — пасля гэтага ўсталяванне перакладу працягнецца.%n%nКалі ўсталёўшчык Millennium прапануе запусціць Steam — пакуль не запускайце.
ru.MillRun=Сейчас откроется установщик Millennium. Пройдите все его шаги и закройте его — после этого установка перевода продолжится.%n%nЕсли установщик Millennium предложит запустить Steam — пока не запускайте.
be.MillStillMissing=Millennium так і не знойдзены ў папцы Steam.%n%nУсё роўна ўсталяваць пераклад? Ён запрацуе, калі потым усталяваць Millennium.
ru.MillStillMissing=Millennium так и не найден в папке Steam.%n%nВсё равно установить перевод? Он заработает, когда вы потом установите Millennium.
be.AutoUpdateTask=Аўтаматычна абнаўляць пераклад (з праверкай подпісу аўтара; змяніць можна потым у наладах плагіна)
ru.AutoUpdateTask=Автоматически обновлять перевод (с проверкой подписи автора; изменить можно потом в настройках плагина)
be.UnAskMillTitle=Выдаліць таксама Millennium?
be.UnAskMill=Пераклад выдалены. Millennium — праграма, праз якую працаваў пераклад, — пакуль застаецца на камп’ютары: ён можа быць патрэбны іншым плагінам і тэмам.%n%nКаб выдаліць і Millennium, трэба спампаваць з інтэрнэту яго афіцыйны ўсталёўшчык (github.com/SteamClientHomebrew/Installer). Гэта будзе зроблена аўтаматычна: файл захаваецца ў часовую папку, будуць правераны яго кантрольная сума і лічбавы подпіс, потым адкрыецца ўсталёўшчык Millennium — у ім выберыце выдаленне. Пасля гэтага спампаваны файл будзе выдалены.
be.UnMillRun=Зараз адкрыецца ўсталёўшчык Millennium. Выберыце ў ім выдаленне і прайдзіце крокі. Пасля яго закрыцця спампаваны файл будзе выдалены.
be.UnMillDownloadFail=Не ўдалося спампаваць усталёўшчык Millennium, Millennium застаўся на камп’ютары.%n%nКаб выдаліць яго, спампуйце ўсталёўшчык з https://steambrew.app, запусціце і выберыце выдаленне.
be.UnMillBadSig=Спампаваны ўсталёўшчык Millennium не прайшоў праверку (кантрольная сума або лічбавы подпіс), таму ён НЕ запушчаны і выдалены. Millennium застаўся на камп’ютары.%n%nКаб выдаліць яго, спампуйце ўсталёўшчык з https://steambrew.app і выберыце выдаленне.
be.UnMillStill=Millennium усё яшчэ ўсталяваны. Каб выдаліць яго, запусціце ўсталёўшчык Millennium з https://steambrew.app і выберыце выдаленне.
ru.UnAskMillTitle=Удалить также Millennium?
ru.UnAskMill=Перевод удалён. Millennium — программа, через которую работал перевод, — пока остаётся на компьютере: он может быть нужен другим плагинам и темам.%n%nЧтобы удалить и Millennium, нужно скачать из интернета его официальный установщик (github.com/SteamClientHomebrew/Installer). Это будет сделано автоматически: файл сохранится во временную папку, будут проверены его контрольная сумма и цифровая подпись, затем откроется установщик Millennium — в нём выберите удаление. После этого скачанный файл будет удалён.
ru.UnMillRun=Сейчас откроется установщик Millennium. Выберите в нём удаление и пройдите шаги. После его закрытия скачанный файл будет удалён.
ru.UnMillDownloadFail=Не удалось скачать установщик Millennium, Millennium остался на компьютере.%n%nЧтобы удалить его, скачайте установщик с https://steambrew.app, запустите и выберите удаление.
ru.UnMillBadSig=Скачанный установщик Millennium не прошёл проверку (контрольная сумма или цифровая подпись), поэтому он НЕ запущен и удалён. Millennium остался на компьютере.%n%nЧтобы удалить его, скачайте установщик с https://steambrew.app и выберите удаление.
ru.UnMillStill=Millennium всё ещё установлен. Чтобы удалить его, запустите установщик Millennium с https://steambrew.app и выберите удаление.
be.AutoSaveFail=Не ўдалося захаваць выбар аўтаабнаўлення. Пераклад усталяваны; змяніце выбар у наладах плагіна ў Millennium (старонка «Steam па-беларуску by Dzed Ahey»).
ru.AutoSaveFail=Не удалось сохранить выбор автообновления. Перевод установлен; измените выбор в настройках плагина в Millennium (страница «Steam па-беларуску by Dzed Ahey»).
be.MillExecFail=Не ўдалося запусціць усталёўшчык Millennium:%n%1
ru.MillExecFail=Не удалось запустить установщик Millennium:%n%1
be.UnMillLeft=Millennium выдалены. У папцы %1 засталіся іншыя файлы (налады Millennium, тэмы або плагіны) — пераклад іх не чапае. Калі яны не патрэбныя, выдаліце папку самі.
ru.UnMillLeft=Millennium удалён. В папке %1 остались другие файлы (настройки Millennium, темы или плагины) — перевод их не трогает. Если они не нужны, удалите папку сами.
be.CloseSteam=Steam зараз запушчаны. Закрыйце яго цалкам (у Steam: меню Steam → Выйсці) і націсніце OK.
ru.CloseSteam=Steam сейчас запущен. Закройте его полностью (в Steam: меню Steam → Выход) и нажмите OK.
be.EnableManually=Плагін усталяваны, але ўключыць яго аўтаматычна не ўдалося.%n%nЗапусціце Steam, адкрыйце налады Millennium, раздзел Plugins, і ўключыце «{#AppName}».
ru.EnableManually=Плагин установлен, но включить его автоматически не удалось.%n%nЗапустите Steam, откройте настройки Millennium, раздел Plugins, и включите «{#AppName}».
be.Done=Плагін «{#AppName}» усталяваны і ўключаны.%n%nЗапусціце Steam. Пераклад працуе, калі мова Steam - руская, украінская, англійская або польская (Steam → Налады → Інтэрфейс → Мова). Найлепш выбраць рускую.
ru.Done=Плагин «{#AppName}» установлен и включён.%n%nЗапустите Steam. Перевод работает, если язык Steam - русский, украинский, английский или польский (Steam → Настройки → Интерфейс → Язык). Лучше всего выбрать русский.
be.UnsafePath=Не ўдалося праверыць шлях да Steam або Millennium. Выберыце папку на лакальным дыску без сімвалічных спасылак і перанакіраванняў.
ru.UnsafePath=Не удалось проверить путь к Steam или Millennium. Выберите папку на локальном диске без символических ссылок и перенаправлений.
be.Preserved=Плагін абноўлены. Ранейшы стан плагіна ў Millennium захаваны.
ru.Preserved=Плагин обновлён. Прежнее состояние плагина в Millennium сохранено.
be.CheckSteamFail=Не ўдалося праверыць, ці закрыты Steam. Праверце даступнасць Windows PowerShell.
ru.CheckSteamFail=Не удалось проверить, закрыт ли Steam. Проверьте доступность Windows PowerShell.
[Tasks]
Name: "autoupdate"; Description: "{cm:AutoUpdateTask}"

[Files]
Source: "settings.ps1"; Flags: dontcopy
Source: "{#StarFile}"; DestDir: "{code:PluginsDir}"; DestName: "{#PluginId}.star"; Flags: ignoreversion; BeforeInstall: CheckTarget
[Code]
const
  PLUGIN_ID = '{#PluginId}';
  // афіцыйны ўсталёўшчык Millennium (падпісаны праз SignPath)
  MILL_URL = '{#MillUrl}';
  MILL_SHA = '{#MillSha256}';
  MILL_THUMBPRINT = '{#MillThumbprint}';
  MILL_SIZE = '{#MillSize}';
  MILL_EXE = 'MillenniumInstaller-Windows.exe';

var
  EnabledOK: Boolean;
  InstallMill: Boolean;
  AutoTaskInit: Boolean;
  AutoReadable: Boolean;
  DownloadPage: TDownloadWizardPage;
  TargetMill: String;
  HadPlugin: Boolean;
  SettingsScript: String;

function WinAttributes(Name: String): LongWord;
  external 'GetFileAttributesW@kernel32.dll stdcall';
function WinDriveType(Root: String): LongWord;
  external 'GetDriveTypeW@kernel32.dll stdcall';

// FILE_ATTRIBUTE_REPARSE_POINT includes junctions. Only absent components
// are allowed to fail the attribute check, never access denied.
function SafePath(const Path: String; WantFile: Boolean): Boolean;
var
  P: String;
  Attr, Err: LongWord;
  I, Start: Integer;
begin
  Result := False;
  if (Length(Path) < 4) or (Copy(Path, 2, 2) <> ':\') or
     (Pos(':', Copy(Path, 3, Length(Path))) > 0) or (Pos('/', Path) > 0) or
     (Pos('"', Path) > 0) or (WinDriveType(Copy(Path, 1, 3)) <> 3) then Exit;
  Start := 4;
  for I := 4 to Length(Path) + 1 do
  begin
    if (I <= Length(Path)) and (Path[I] <> '\') then Continue;
    if (Start = I) or (Path[I - 1] = '.') or (Path[I - 1] = ' ') then Exit;
    P := Copy(Path, 1, I - 1);
    Attr := WinAttributes(P);
    if Attr = $FFFFFFFF then
    begin
      Err := DLLGetLastError;
      if (Err <> 2) and (Err <> 3) then Exit;
    end
    else if ((Attr and $400) <> 0) or
            (((Attr and $10) = 0) <> (WantFile and (I > Length(Path)))) then Exit;
    Start := I + 1;
  end;
  Result := True;
end;

function UserMode: Boolean;
begin
  Result := (not IsAdminInstallMode) and (not IsAdmin);
end;

function SafeMill(const Mill: String): Boolean;
begin
  Result := SafePath(Mill + '\plugins\' + PLUGIN_ID + '.star', True) and
            SafePath(Mill + '\config\config.json', True);
end;

function SafeTarget(const App: String): Boolean;
begin
  Result := SafePath(App + '\_pa-belarusku-steam', False) and SafeMill(App + '\millennium');
  if Result and UserMode then Result := SafeMill(ExpandConstant('{localappdata}\Millennium'));
end;

function IsSteamDir(const Dir: String): Boolean;
begin
  Result := SafePath(AddBackslash(Dir) + 'steam.exe', True) and
            FileExists(AddBackslash(Dir) + 'steam.exe');
end;

function SlashesToBackslashes(S: String): String;
begin
  StringChangeEx(S, '/', '\', True);
  Result := S;
end;

function FindSteamDir: String;
var
  S: String;
begin
  if UserMode and RegQueryStringValue(HKCU, 'Software\Valve\Steam', 'SteamPath', S) then
  begin
    S := SlashesToBackslashes(S);
    if IsSteamDir(S) then begin Result := S; Exit; end;
  end;
  if RegQueryStringValue(HKLM32, 'SOFTWARE\Valve\Steam', 'InstallPath', S) then
    if IsSteamDir(S) then begin Result := S; Exit; end;
  if IsWin64 then
    if RegQueryStringValue(HKLM64, 'SOFTWARE\Valve\Steam', 'InstallPath', S) then
      if IsSteamDir(S) then begin Result := S; Exit; end;
  Result := ExpandConstant('{commonpf32}\Steam');
end;

function GetDefaultDir(Param: String): String;
begin
  Result := FindSteamDir;
end;

// Millennium сапраўды ўсталяваны: яго бібліятэка wsock32.dll у папцы Steam або яго папкі bin/lib.
// Адна толькі папка millennium не лічыцца: пасля выдалення Millennium у ёй застаюцца налады (config).
function MillInstalledIn(const Dir: String): Boolean;
begin
  Result := FileExists(AddBackslash(Dir) + 'wsock32.dll') or
            DirExists(AddBackslash(Dir) + 'millennium\bin') or
            DirExists(AddBackslash(Dir) + 'millennium\lib');
end;

// Пры павышаных правах не карыстаемся HKCU і LocalAppData адміністратара.
function MillDirFor(const Dir: String): String;
var
  Local: String;
begin
  Result := AddBackslash(Dir) + 'millennium';
  if (not UserMode) or MillInstalledIn(Dir) then Exit;
  Local := ExpandConstant('{localappdata}\Millennium');
  if DirExists(Local + '\bin') or DirExists(Local + '\lib') then Result := Local;
end;

function HasMillennium(const Dir: String): Boolean;
begin
  Result := MillInstalledIn(Dir) or (MillDirFor(Dir) <> AddBackslash(Dir) + 'millennium');
end;

function PluginsDir(Param: String): String;
begin
  if TargetMill <> '' then Result := TargetMill + '\plugins'
  else Result := MillDirFor(WizardDirValue) + '\plugins';
end;
// ---- PowerShell без падстаноўкі шляхоў у код ----
// Скрыпты фіксаваныя і кладуцца ў {tmp}; шляхі і хешы перадаюцца ім АРГУМЕНТАМІ ў двукоссі
// (у шляхах Windows двукоссяў не бывае), таму апостраф або іншыя сімвалы ў шляху не становяцца кодам.
function PowerShellExe: String;
begin
  Result := ExpandConstant('{sys}\WindowsPowerShell\v1.0\powershell.exe');
end;

// Запускае фіксаваны скрыпт Body з аргументамі Args. Вяртае код выхаду або -1, калі не запусціўся.
function RunPSScript(const Name, Body, Args: String): Integer;
var
  Script: String;
  RC: Integer;
begin
  Result := -1;
  Script := ExpandConstant('{tmp}\') + Name;
  if not SaveStringToFile(Script, Body, False) then Exit;
  if Exec(PowerShellExe, '-NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File "' + Script + '" ' + Args,
          ExpandConstant('{sys}'), SW_HIDE, ewWaitUntilTerminated, RC) then
    Result := RC;
  DeleteFile(Script);
end;

// Файл — менавіта той усталёўшчык Millennium, які зафіксаваны ў гэтым выпуску перакладу:
// SHA-256 супадае з зафіксаваным, а лічбавы подпіс Authenticode сапраўдны (SignPath).
function MillFileOK(const FileName: String): Boolean;
begin
  Result := RunPSScript('steambe-check.ps1',
    'param([string]$Path, [string]$Sha, [string]$Thumbprint, [int]$Size)' + #13#10 +
    '$ErrorActionPreference = ''Stop''' + #13#10 +
    'try {' + #13#10 +
    '  $env:PSModulePath = $PSHOME + ''\Modules''' + #13#10 +
    '  if ([IO.FileInfo]::new($Path).Length -ne $Size) { exit 2 }' + #13#10 +
    '  if ((Get-FileHash -Algorithm SHA256 -LiteralPath $Path).Hash -ne $Sha) { exit 2 }' + #13#10 +
    '  $s = Get-AuthenticodeSignature -LiteralPath $Path' + #13#10 +
    '  if ($s.Status -ne ''Valid'' -or $s.SignerCertificate.Thumbprint -ne $Thumbprint) { exit 3 }' + #13#10 +
    '  exit 0' + #13#10 +
    '} catch { exit 1 }' + #13#10,
    '"' + FileName + '" "' + MILL_SHA + '" "' + MILL_THUMBPRINT + '" ' + MILL_SIZE) = 0;
end;

// Спампоўка (для выдалення: у дэінсталятары няма старонкі спампоўкі Inno)
function DownloadFile(const Url, OutFile: String): Boolean;
begin
  Result := (RunPSScript('steambe-download.ps1',
    'param([string]$Url, [string]$Out)' + #13#10 +
    '$ErrorActionPreference = ''Stop''' + #13#10 +
    '$ProgressPreference = ''SilentlyContinue''' + #13#10 +
    'try {' + #13#10 +
    '  $env:PSModulePath = $PSHOME + ''\Modules''' + #13#10 +
    '  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12' + #13#10 +
    '  Invoke-WebRequest -UseBasicParsing -Uri $Url -OutFile $Out' + #13#10 +
    '  exit 0' + #13#10 +
    '} catch { exit 1 }' + #13#10,
    '"' + Url + '" "' + OutFile + '"') = 0) and FileExists(OutFile);
end;

function SteamStatus: String;
var
  RC: Integer;
begin
  Result := CustomMessage('CheckSteamFail');
  if Exec(PowerShellExe, '-NoProfile -NonInteractive -Command "try { ' +
    'foreach ($n in ''steam'',''steamwebhelper'',''millennium.luavm64'') { ' +
    'if ([Diagnostics.Process]::GetProcessesByName($n).Length) { exit 10 } }; ' +
    'exit 0 } catch { exit 1 }"', ExpandConstant('{sys}'), SW_HIDE, ewWaitUntilTerminated, RC) then
  begin
    if RC = 0 then Result := ''
    else if RC = 10 then Result := CustomMessage('CloseSteam');
  end;
end;

function WaitSteamClosed(Silent: Boolean): Boolean;
var
  Problem: String;
begin
  Result := False;
  Problem := SteamStatus;
  while Problem <> '' do
  begin
    if Silent then Exit;
    if TaskDialogMsgBox('', Problem, mbInformation, MB_OKCANCEL, ['OK', CustomMessage('BtnCancel')], 0) <> IDOK then Exit;
    Problem := SteamStatus;
  end;
  Result := True;
end;

// Забараняем запіс і замену файла ад пачатку праверкі да закрыцця працэсу.
function RunVerifiedMillennium(const Exe, BadSig: String): Boolean;
var
  Guard: TFileStream;
  RC: Integer;
begin
  Result := False;
  try
    Guard := TFileStream.Create(Exe, fmOpenRead or fmShareDenyWrite);
    try
      if not MillFileOK(Exe) then
      begin
        MsgBox(CustomMessage(BadSig), mbError, MB_OK);
        Exit;
      end;
      Result := Exec(Exe, '', ExpandConstant('{tmp}'), SW_SHOW, ewWaitUntilTerminated, RC);
      if not Result then
        MsgBox(FmtMessage(CustomMessage('MillExecFail'), [SysErrorMessage(RC)]), mbError, MB_OK);
    finally
      Guard.Free;
    end;
  except
    MsgBox(CustomMessage(BadSig), mbError, MB_OK);
  end;
end;

// Спампоўка, праверка і запуск афіцыйнага ўсталёўшчыка Millennium. False — застаемся на старонцы.
function InstallMillennium: Boolean;
var
  Exe: String;
begin
  Result := False;
  Exe := ExpandConstant('{tmp}\') + MILL_EXE;
  DownloadPage.Clear;
  // трэці параметр — чаканы SHA-256: Inno сам правярае спампаваны файл
  DownloadPage.Add(MILL_URL, MILL_EXE, MILL_SHA);
  DownloadPage.Show;
  try
    try
      DownloadPage.Download;
    except
      DeleteFile(Exe);
      MsgBox(FmtMessage(CustomMessage('MillDownloadFail'), [GetExceptionMessage]), mbError, MB_OK);
      Exit;
    end;
  finally
    DownloadPage.Hide;
  end;
  try
    MsgBox(CustomMessage('MillRun'), mbInformation, MB_OK);
    if not RunVerifiedMillennium(Exe, 'MillBadSig') then Exit;
  finally
    // спампаваны ўсталёўшчык Millennium выдаляецца адразу (а ўся {tmp} — пры выхадзе)
    DeleteFile(Exe);
  end;
  // усталёўшчык Millennium мог запусціць Steam — перад усталяваннем перакладу ён павінен быць закрыты
  if not WaitSteamClosed(False) then Exit;
  if HasMillennium(WizardDirValue) then
    Result := True
  else
    Result := TaskDialogMsgBox('', CustomMessage('MillStillMissing'), mbConfirmation, MB_YESNO, [CustomMessage('BtnYes'), CustomMessage('BtnNo')], 0) = IDYES;
end;

procedure InitializeWizard;
begin
  DownloadPage := CreateDownloadPage(SetupMessage(msgWizardPreparing), SetupMessage(msgPreparingDesc), nil);
  WizardForm.SelectDirLabel.Caption := CustomMessage('SelectSteam');
  if not IsSteamDir(WizardForm.DirEdit.Text) then
    WizardForm.DirEdit.Text := FindSteamDir;
end;

function NextButtonClick(CurPageID: Integer): Boolean;
begin
  Result := True;
  if CurPageID = wpSelectDir then
  begin
    if WizardSilent then Exit;
    if not IsSteamDir(WizardDirValue) then
    begin
      MsgBox(CustomMessage('NotSteamDir'), mbError, MB_OK);
      Result := False;
      Exit;
    end;
    if not SafeTarget(WizardDirValue) then
    begin
      MsgBox(CustomMessage('UnsafePath'), mbError, MB_OK);
      Result := False;
      Exit;
    end;
    InstallMill := False;
    if not HasMillennium(WizardDirValue) then
      // (масіў не з пачатку радка: радок, які пачынаецца з «[», Inno лічыць назвай раздзела)
      case TaskDialogMsgBox(CustomMessage('AskMillTitle'), CustomMessage('AskMillennium'), mbConfirmation, MB_YESNOCANCEL, [
                              CustomMessage('AskMillYes'), CustomMessage('AskMillNo'), CustomMessage('BtnCancel')], 0) of
        IDYES: InstallMill := True;
        IDCANCEL: begin Result := False; Exit; end;
      end;
  end;
  if CurPageID = wpReady then
  begin
    Result := WaitSteamClosed(WizardSilent);
    if Result and (not WizardSilent) and InstallMill and not HasMillennium(WizardDirValue) then
      Result := InstallMillennium;
  end;
end;

// Апошняя праверка (працуе і пры ціхім усталяванні)
function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  App: String;
begin
  App := ExpandConstant('{app}');
  if not SafeTarget(App) then Result := CustomMessage('UnsafePath')
  else if not IsSteamDir(App) then Result := CustomMessage('NotSteamDir')
  else Result := SteamStatus;
  if Result = '' then
  begin
    TargetMill := MillDirFor(App);
    HadPlugin := FileExists(TargetMill + '\plugins\' + PLUGIN_ID + '.star');
  end;
end;

procedure CheckTarget;
begin
  if (TargetMill = '') or not SafeMill(TargetMill) or
     (TargetMill <> MillDirFor(ExpandConstant('{app}'))) or
     (HadPlugin <> FileExists(TargetMill + '\plugins\' + PLUGIN_ID + '.star')) then
    RaiseException(CustomMessage('UnsafePath'));
end;

// Шлях да профілю вызначае зыходны карыстальнік. Пры запуску ўручную
// ад імя адміністратара скрыпт адмовіцца мяняць яго асабістыя налады.
function Settings(const Args: String; OriginalUser: Boolean): Integer;
var
  Cmd: String;
  RC: Integer;
  Ran: Boolean;
  Guard: TFileStream;
begin
  Result := -1;
  try
    if SettingsScript = '' then
    begin
      ExtractTemporaryFile('settings.ps1');
      SettingsScript := ExpandConstant('{tmp}\settings.ps1');
    end;
    Guard := TFileStream.Create(SettingsScript, fmOpenRead or fmShareDenyWrite);
    try
      if CompareText(GetSHA256OfFile(SettingsScript), '{#SettingsHash}') <> 0 then Exit;
      Cmd := '-NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File "' + SettingsScript + '" ' + Args;
      if OriginalUser then
        Ran := ExecAsOriginalUser(PowerShellExe, Cmd, ExpandConstant('{sys}'), SW_HIDE, ewWaitUntilTerminated, RC)
      else
        Ran := Exec(PowerShellExe, Cmd, ExpandConstant('{sys}'), SW_HIDE, ewWaitUntilTerminated, RC);
      if Ran then Result := RC;
    finally
      Guard.Free;
    end;
  except
    Log('Unable to process plugin settings');
  end;
end;

procedure CurStepChanged(CurStep: TSetupStep);
var
  Choice: String;
begin
  if CurStep = ssPostInstall then
  begin
    // Ціхае абнаўленне не павінна скідаць выбар з налад плагіна.
    if not WizardSilent then
    begin
      if WizardIsTaskSelected('autoupdate') then Choice := '1' else Choice := '0';
      if (not AutoReadable) or (Settings('-Action WriteAuto -Value ' + Choice, True) <> 0) then
        MsgBox(CustomMessage('AutoSaveFail'), mbError, MB_OK);
    end;
    EnabledOK := False;
    if not HadPlugin then
    begin
      EnabledOK := SafeMill(TargetMill) and (SteamStatus = '') and
                   (Settings('-Action Enable -Mill "' + TargetMill + '"', False) = 0);
      if (not EnabledOK) and (not WizardSilent) then
        MsgBox(CustomMessage('EnableManually'), mbInformation, MB_OK);
    end;
  end;
end;

procedure CurPageChanged(CurPageID: Integer);
var
  A: Integer;
begin
  // пры абнаўленні — пачынаем з таго выбару, які ўжо зроблены ў наладах плагіна
  if (CurPageID = wpSelectTasks) and not WizardSilent and not AutoTaskInit then
  begin
    AutoTaskInit := True;
    A := Settings('-Action ReadAuto', True);
    AutoReadable := (A = 10) or (A = 11) or (A = 12);
    if A = 10 then WizardSelectTasks('!autoupdate')
    else if A = 11 then WizardSelectTasks('autoupdate');
  end;
  if CurPageID = wpFinished then
    if HadPlugin then WizardForm.FinishedLabel.Caption := CustomMessage('Preserved')
    else if EnabledOK then WizardForm.FinishedLabel.Caption := CustomMessage('Done');
end;

// ---- Выдаленне Millennium разам з перакладам (па жаданні карыстальніка) ----
// Зафіксаваны афіцыйны ўсталёўшчык Millennium спампоўваецца ва ўнікальную часовую папку {tmp},
// правяраюцца SHA-256 і подпіс, ён запускаецца (карыстальнік выбірае ў ім выдаленне), потым файл выдаляецца.
// Не выдаляем налады, дампы і рэзервовыя копіі.
procedure UninstallMillennium;
var
  App, Exe: String;
begin
  App := ExpandConstant('{app}');
  Exe := ExpandConstant('{tmp}\') + MILL_EXE;
  DeleteFile(Exe);
  if not DownloadFile(MILL_URL, Exe) then
  begin
    DeleteFile(Exe);
    MsgBox(CustomMessage('UnMillDownloadFail'), mbError, MB_OK);
    Exit;
  end;
  try
    if not WaitSteamClosed(False) then Exit;
    MsgBox(CustomMessage('UnMillRun'), mbInformation, MB_OK);
    if not RunVerifiedMillennium(Exe, 'UnMillBadSig') then Exit;
  finally
    DeleteFile(Exe);
  end;
  if HasMillennium(App) then
    MsgBox(CustomMessage('UnMillStill'), mbInformation, MB_OK)
  else if DirExists(AddBackslash(App) + 'millennium') then
    MsgBox(FmtMessage(CustomMessage('UnMillLeft'), [AddBackslash(App) + 'millennium']), mbInformation, MB_OK);
end;

function InitializeUninstall: Boolean;
begin
  Result := SafeTarget(ExpandConstant('{app}'));
  if not Result then
  begin
    if not UninstallSilent then MsgBox(CustomMessage('UnsafePath'), mbError, MB_OK);
    Exit;
  end;
  Result := WaitSteamClosed(UninstallSilent);
end;
procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if (CurUninstallStep = usPostUninstall) and (not UninstallSilent) and HasMillennium(ExpandConstant('{app}')) then
    if MsgBox(CustomMessage('UnAskMillTitle') + #13#10#13#10 + CustomMessage('UnAskMill'),
              mbConfirmation, MB_YESNO or MB_DEFBUTTON2) = IDYES then
      UninstallMillennium;
end;
