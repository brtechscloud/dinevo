using System;
using System.Diagnostics;
using System.Text.RegularExpressions;

// Supabase launches docker.exe directly on Windows. Keep argv quoting intact,
// including arguments such as health checks that contain embedded quotes.
class Docker
{
    static int Main(string[] args)
    {
        string command = Regex.Replace(Environment.CommandLine, @"^(?:""[^""]+""|\S+)\s*", "");
        if (args.Length > 0 && args[0] == "create")
        {
            var ports = new Regex(@"(?<=\s-p )(\d+:\d+)(?=\s|$)");
            // Reject unknown publishing syntax before creating the container.
            if (ports.Matches(command).Count != Array.FindAll(args, a => a == "-p").Length)
                return 1;
            command = ports.Replace(command, "127.0.0.1:$1");
        }
        var start = new ProcessStartInfo(Environment.GetEnvironmentVariable("DINEVO_DOCKER"), command);
        start.UseShellExecute = false;
        using (var process = Process.Start(start))
        {
            process.WaitForExit();
            return process.ExitCode;
        }
    }
}
