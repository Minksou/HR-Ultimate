; Passage de « Ultimate PDF » à « HR Ultimate » :
; avant l'installation, l'ancienne application (même logiciel, ancien nom) est désinstallée
; sans toucher aux données (paramètres, salariés, modèles modifiés restent en place :
; ils sont rangés sous l'identifiant fr.ultimatepdf.app, inchangé).
; Ses raccourcis (bureau, menu Démarrer, barre des tâches) sont retirés et recréés sous le nouveau nom.

Var HrOldUninstaller
Var HrOldDir
Var HrHadDesktop

!macro NSIS_HOOK_PREINSTALL
  StrCpy $HrHadDesktop 0
  ReadRegStr $HrOldUninstaller HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Ultimate PDF" "UninstallString"
  ${If} $HrOldUninstaller != ""
    ${If} ${FileExists} "$DESKTOP\Ultimate PDF.lnk"
      StrCpy $HrHadDesktop 1
    ${EndIf}
    ; UninstallString vaut "C:\...\uninstall.exe" (avec guillemets)
    StrCpy $HrOldUninstaller $HrOldUninstaller -1 1
    ${GetParent} $HrOldUninstaller $HrOldDir
    ${If} ${FileExists} "$HrOldUninstaller"
      ExecWait '"$HrOldUninstaller" /S _?=$HrOldDir'
      Delete "$HrOldUninstaller"
      RMDir "$HrOldDir"
    ${EndIf}
    ; Au cas où il resterait des traces de l'ancien nom
    DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Ultimate PDF"
    Delete "$DESKTOP\Ultimate PDF.lnk"
    Delete "$SMPROGRAMS\Ultimate PDF.lnk"
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ${If} $HrHadDesktop = 1
  ${AndIfNot} ${FileExists} "$DESKTOP\${PRODUCTNAME}.lnk"
    CreateShortcut "$DESKTOP\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
  ${EndIf}
!macroend
