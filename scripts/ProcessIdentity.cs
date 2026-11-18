using System;
using System.Diagnostics;
using System.Globalization;

// Same property and UTC ticks used by IWSDK's PowerShell probe.
// No shell evaluation, elevated privileges, process mutation, or PID-only trust.
public static class ProcessIdentity {
    public static int Main(string[] args) {
        int pid;
        if (args.Length != 1 || !Int32.TryParse(args[0], NumberStyles.None,
                CultureInfo.InvariantCulture, out pid) || pid <= 0) return 2;
        try {
            using (Process process = Process.GetProcessById(pid)) {
                Console.WriteLine(process.StartTime.ToUniversalTime().Ticks.ToString(CultureInfo.InvariantCulture));
            }
            return 0;
        } catch { return 3; }
    }
}
