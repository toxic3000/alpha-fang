; Al desinstalar (no al actualizar), quita «arrancar con Windows».
!macro NSIS_HOOK_POSTUNINSTALL
  ${If} $UpdateMode <> 1
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Alpha Fang"
  ${EndIf}
!macroend
