Unicode true
RequestExecutionLevel user
SetCompressor /SOLID lzma
Name "NEXUS"
Icon "../desktop/icons/icon.ico"
UninstallIcon "../desktop/icons/icon.ico"
InstallDir "$LOCALAPPDATA\Programs\NEXUS"
!ifndef APP
  !define APP "../dist/releases/v1.1.0/NEXUS-windows-x64.exe"
!endif
!ifndef OUTPUT
  !define OUTPUT "../dist/releases/v1.1.0/NEXUS-windows-x64-setup.exe"
!endif
OutFile "${OUTPUT}"
VIProductVersion "1.1.0.0"
VIAddVersionKey "ProductName" "NEXUS"
VIAddVersionKey "FileDescription" "NEXUS installer"
VIAddVersionKey "FileVersion" "1.1.0"
VIAddVersionKey "LegalCopyright" "NEXUS contributors"
!define uninstall "Software\Microsoft\Windows\CurrentVersion\Uninstall\local.nexus.desktop"
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles

Function .onInit
  IfSilent ready
  MessageBox MB_OKCANCEL|MB_ICONINFORMATION "Install NEXUS 1.1.0 for this Windows account? Close any running copy first. NEXUS requires the Microsoft Edge WebView2 runtime." IDOK ready
  Abort
  ready:
FunctionEnd

Section "Install"
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  File /oname=NEXUS.exe "${APP}"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\NEXUS.lnk" "$INSTDIR\NEXUS.exe"
  WriteRegStr HKCU "${uninstall}" "DisplayName" "NEXUS"
  WriteRegStr HKCU "${uninstall}" "DisplayIcon" "$INSTDIR\NEXUS.exe"
  WriteRegStr HKCU "${uninstall}" "DisplayVersion" "1.1.0"
  WriteRegStr HKCU "${uninstall}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${uninstall}" "NoModify" 1
  WriteRegDWORD HKCU "${uninstall}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  Delete "$SMPROGRAMS\NEXUS.lnk"
  Delete "$INSTDIR\NEXUS.exe"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${uninstall}"
SectionEnd
