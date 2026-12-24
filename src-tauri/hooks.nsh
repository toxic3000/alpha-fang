; Pasos propios del instalador de Alfa Fang.
Var OldRun
Var HadRun

; Al actualizar, la opción que viene marcada desinstala la versión anterior, y eso apaga «Arrancar con Windows».
; Se mira al abrir el instalador, antes de esa página, y se vuelve a poner al terminar.
!define MUI_CUSTOMFUNCTION_GUIINIT AfRememberRun
Function AfRememberRun
  ReadRegStr $HadRun HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Alfa Fang"
FunctionEnd

; Antes se llamaba «Alpha Fang». Al instalar Alfa Fang se quita esa instalación vieja sin tocar tus datos
; (el desinstalador en silencio no borra la carpeta de datos), y si arrancaba con Windows lo sigue haciendo.
!macro NSIS_HOOK_PREINSTALL
  StrCpy $OldRun ""
  ReadRegStr $OldRun HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Alpha Fang"
  ReadRegStr $R0 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Alpha Fang" "InstallLocation"
  StrCpy $R1 $R0 1
  ${If} $R1 == '"'   ; viene entre comillas: se quitan
    StrCpy $R0 $R0 "" 1
    StrCpy $R0 $R0 -1
  ${EndIf}
  ${If} $R0 != ""
  ${AndIf} ${FileExists} "$R0\uninstall.exe"
    ExecWait '"$R0\uninstall.exe" /S _?=$R0'
    Delete "$R0\uninstall.exe"
    RMDir "$R0"
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ${If} "$OldRun$HadRun" != ""
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Alfa Fang" '"$INSTDIR\${MAINBINARYNAME}.exe" --segundo-plano'
  ${EndIf}
!macroend

; Al desinstalar (no al actualizar), quita «arrancar con Windows».
!macro NSIS_HOOK_POSTUNINSTALL
  ${If} $UpdateMode <> 1
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Alfa Fang"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Alpha Fang"
  ${EndIf}
!macroend
