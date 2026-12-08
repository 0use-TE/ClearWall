!macro NSIS_HOOK_PREFINISHPAGE
  ; Desktop shortcut is already created in POSTINSTALL with zero-UAC Task Scheduler target
  !ifdef MUI_FINISHPAGE_SHOWREADME
    !undef MUI_FINISHPAGE_SHOWREADME
  !endif
  !ifdef MUI_FINISHPAGE_SHOWREADME_TEXT
    !undef MUI_FINISHPAGE_SHOWREADME_TEXT
  !endif
  !ifdef MUI_FINISHPAGE_SHOWREADME_FUNCTION
    !undef MUI_FINISHPAGE_SHOWREADME_FUNCTION
  !endif
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ; Register Windows Task Scheduler entry for zero-UAC elevated launch
  FileOpen $0 "$TEMP\clearwall_skip_uac.xml" w
  FileWrite $0 '<?xml version="1.0" encoding="UTF-8"?>$\r$\n'
  FileWrite $0 '<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">$\r$\n'
  FileWrite $0 '  <RegistrationInfo>$\r$\n'
  FileWrite $0 '    <Description>Launch ClearWall with administrator privileges without UAC prompt</Description>$\r$\n'
  FileWrite $0 '  </RegistrationInfo>$\r$\n'
  FileWrite $0 '  <Triggers />$\r$\n'
  FileWrite $0 '  <Principals>$\r$\n'
  FileWrite $0 '    <Principal id="Author">$\r$\n'
  FileWrite $0 '      <LogonType>InteractiveToken</LogonType>$\r$\n'
  FileWrite $0 '      <RunLevel>HighestAvailable</RunLevel>$\r$\n'
  FileWrite $0 '    </Principal>$\r$\n'
  FileWrite $0 '  </Principals>$\r$\n'
  FileWrite $0 '  <Settings>$\r$\n'
  FileWrite $0 '    <MultipleInstancesPolicy>Parallel</MultipleInstancesPolicy>$\r$\n'
  FileWrite $0 '    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>$\r$\n'
  FileWrite $0 '    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>$\r$\n'
  FileWrite $0 '    <AllowHardTerminate>true</AllowHardTerminate>$\r$\n'
  FileWrite $0 '    <StartWhenAvailable>false</StartWhenAvailable>$\r$\n'
  FileWrite $0 '    <RunOnlyIfNetworkAvailable>false</RunOnlyIfNetworkAvailable>$\r$\n'
  FileWrite $0 '    <IdleSettings>$\r$\n'
  FileWrite $0 '      <StopOnIdleEnd>false</StopOnIdleEnd>$\r$\n'
  FileWrite $0 '      <RestartOnIdle>false</RestartOnIdle>$\r$\n'
  FileWrite $0 '    </IdleSettings>$\r$\n'
  FileWrite $0 '    <AllowStartOnDemand>true</AllowStartOnDemand>$\r$\n'
  FileWrite $0 '    <Enabled>true</Enabled>$\r$\n'
  FileWrite $0 '    <Hidden>false</Hidden>$\r$\n'
  FileWrite $0 '    <RunOnlyIfIdle>false</RunOnlyIfIdle>$\r$\n'
  FileWrite $0 '    <WakeToRun>false</WakeToRun>$\r$\n'
  FileWrite $0 '    <ExecutionTimeLimit>PT0S</ExecutionTimeLimit>$\r$\n'
  FileWrite $0 '    <Priority>7</Priority>$\r$\n'
  FileWrite $0 '  </Settings>$\r$\n'
  FileWrite $0 '  <Actions Context="Author">$\r$\n'
  FileWrite $0 '    <Exec>$\r$\n'
  FileWrite $0 '      <Command>$INSTDIR\${MAINBINARYNAME}.exe</Command>$\r$\n'
  FileWrite $0 '      <WorkingDirectory>$INSTDIR</WorkingDirectory>$\r$\n'
  FileWrite $0 '    </Exec>$\r$\n'
  FileWrite $0 '  </Actions>$\r$\n'
  FileWrite $0 '</Task>$\r$\n'
  FileClose $0

  nsExec::ExecToLog '"$SYSDIR\schtasks.exe" /Create /TN "ClearWallSkipUAC" /XML "$TEMP\clearwall_skip_uac.xml" /F'
  Delete "$TEMP\clearwall_skip_uac.xml"

  ; Point default Start Menu and Desktop shortcuts directly to the zero-UAC task
  CreateShortCut "$SMPROGRAMS\${PRODUCTNAME}.lnk" "$SYSDIR\schtasks.exe" '/run /tn "ClearWallSkipUAC"' "$INSTDIR\${MAINBINARYNAME}.exe" 0 SW_SHOWMINIMIZED "" "${PRODUCTNAME}"
  CreateShortCut "$DESKTOP\${PRODUCTNAME}.lnk" "$SYSDIR\schtasks.exe" '/run /tn "ClearWallSkipUAC"' "$INSTDIR\${MAINBINARYNAME}.exe" 0 SW_SHOWMINIMIZED "" "${PRODUCTNAME}"
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ${If} $UpdateMode <> 1
    nsExec::ExecToLog '"$SYSDIR\schtasks.exe" /Delete /TN "ClearWallSkipUAC" /F'
    Delete "$DESKTOP\${PRODUCTNAME}.lnk"
    Delete "$SMPROGRAMS\${PRODUCTNAME}.lnk"
  ${EndIf}
!macroend
