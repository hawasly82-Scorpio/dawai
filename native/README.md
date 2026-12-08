# Dawai mobile alarm editions

The native apps load the Dawai site on first use and keep their own local medicine records. Only reminder times and the selected voice language are passed to the operating system. The app groups doses at the same instant into one alarm. Stopping an alarm does not record medication intake.

The Android trial package is org.dawai.reminders. To rebuild with Android SDK 35 and JDK 17 or newer, set the paths and private signing variables documented at the start of android/build.sh. Keep the same signing certificate for package updates. Android schedules up to 128 distinct times within the next 35 days. Opening the app renews this window. Alarms and notifications must be allowed. The optional Clock action copies only the next time of day to a separate alarm selected by the user.

The iPhone project targets iOS 26. With Xcode 26 and XcodeGen, run bash native/ios/prepare.sh, open the generated project, select an Apple development team and sign for device installation or TestFlight. The alarm edition requests AlarmKit permission and schedules the next 24 distinct times within 35 days. The snooze action schedules a new reminder in five minutes. Alert presentation and sound duration are controlled by iOS.
