!include "MUI2.nsh"

!define APP_NAME "YUJIN's Desk"
!define APP_EXE "YUJINs-Desk.exe"
!define APP_VERSION "4.0.0"
!define APP_PUBLISHER "YUJIN"
!define UNINST_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\YUJINsDesk"

Name "${APP_NAME} ${APP_VERSION}"
OutFile "..\..\dist\YUJINs-Desk-v4-Setup.exe"
InstallDir "$LOCALAPPDATA\YUJINsDesk"
InstallDirRegKey HKCU "${UNINST_KEY}" "InstallLocation"
RequestExecutionLevel user
SetCompressor /SOLID lzma
Unicode true

!define MUI_ICON "yujins-desk.ico"
!define MUI_UNICON "yujins-desk.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "Welcome to ${APP_NAME}"
!define MUI_WELCOMEPAGE_TEXT "Fast, cozy installation for YUJIN's Desk (v${APP_VERSION}) — your 5-cat student life manager for PUPSIS grades, schedules, Google Calendar sync, Personal Trainer, Notes, and Budget.$\r$\n$\r$\nNo admin password required. Your data stays private on your PC."
!define MUI_FINISHPAGE_RUN "$INSTDIR\${APP_EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "Launch ${APP_NAME} now"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "English"

Section "Install"
  SetOutPath "$INSTDIR"
  File "..\..\dist\YUJINs-Desk-v4-Portable.exe"
  Delete "$INSTDIR\${APP_EXE}"
  Rename "$INSTDIR\YUJINs-Desk-v4-Portable.exe" "$INSTDIR\${APP_EXE}"
  File "yujins-desk.ico"

  ; Start Menu shortcuts
  CreateDirectory "$SMPROGRAMS\${APP_NAME}"
  CreateShortCut "$SMPROGRAMS\${APP_NAME}\${APP_NAME}.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\yujins-desk.ico" 0
  CreateShortCut "$SMPROGRAMS\${APP_NAME}\Uninstall ${APP_NAME}.lnk" "$INSTDIR\Uninstall.exe" "" "$INSTDIR\yujins-desk.ico" 0

  ; Desktop shortcut
  CreateShortCut "$DESKTOP\${APP_NAME}.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\yujins-desk.ico" 0

  ; Write Uninstaller & Add/Remove Programs entry
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayName" "${APP_NAME}"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKCU "${UNINST_KEY}" "Publisher" "${APP_PUBLISHER}"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayIcon" "$INSTDIR\yujins-desk.ico"
  WriteRegStr HKCU "${UNINST_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINST_KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  Delete "$DESKTOP\${APP_NAME}.lnk"
  Delete "$SMPROGRAMS\${APP_NAME}\${APP_NAME}.lnk"
  Delete "$SMPROGRAMS\${APP_NAME}\Uninstall ${APP_NAME}.lnk"
  RMDir "$SMPROGRAMS\${APP_NAME}"

  Delete "$INSTDIR\${APP_EXE}"
  Delete "$INSTDIR\yujins-desk.ico"
  Delete "$INSTDIR\Uninstall.exe"
  ; Note: WebProfile is preserved unless manually deleted so user data isn't accidentally wiped on reinstall
  RMDir "$INSTDIR"

  DeleteRegKey HKCU "${UNINST_KEY}"
SectionEnd
