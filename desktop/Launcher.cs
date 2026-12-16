// GestureFlow.exe: starts the local server, opens the app in its own window, and stops the server when the window closes.
// The window belongs to Edge (or Chrome), because only they include the speech service that voice control needs.
using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;

[assembly: AssemblyTitle("GestureFlow")]
[assembly: AssemblyProduct("GestureFlow")]
[assembly: AssemblyVersion("1.0.0.0")]

static class Launcher
{
    const string Url = "http://localhost:5210";

    [STAThread]
    static void Main()
    {
        string root = AppDomain.CurrentDomain.BaseDirectory, data = Path.Combine(root, "data");
        Process server = null;
        bool first;
        using (new Mutex(true, "GestureFlow.Desktop", out first))
        {
            try
            {
                string browser = FindBrowser();
                if (browser == null) { Say("GestureFlow needs Microsoft Edge or Google Chrome."); return; }
                Directory.CreateDirectory(data);
                if (!Ready())
                {
                    var s = new ProcessStartInfo(Path.Combine(root, "runtime", "node.exe"), "\"" + Path.Combine(root, "app", "server", "index.js") + "\"");
                    s.UseShellExecute = false; s.CreateNoWindow = true; s.RedirectStandardInput = true;
                    s.EnvironmentVariables["DATA_DIR"] = data;
                    s.EnvironmentVariables["PORT"] = "5210";
                    s.EnvironmentVariables["GESTUREFLOW_DESKTOP"] = "1";      // the server stops when this program stops
                    server = Process.Start(s);
                    for (int i = 0; i < 100 && !Ready(); i++)
                    {
                        if (server.HasExited) { Say("The GestureFlow server could not start. Another program may be using port 5210."); return; }
                        Thread.Sleep(200);
                    }
                    if (!Ready()) { Say("The GestureFlow server did not answer."); return; }
                }
                var w = new ProcessStartInfo(browser, "--app=" + Url + " --user-data-dir=\"" + Path.Combine(data, "window") + "\" --no-first-run --no-default-browser-check --disable-background-mode --start-maximized");
                w.UseShellExecute = false;
                using (Process window = Process.Start(w)) window.WaitForExit();
                // Edge sometimes restarts itself or hands the window to another process, so the end of that process
                // does not mean the window is closed. The server stops only after the window's own lock is free for 5 seconds.
                string windowLock = Path.Combine(data, "window", "lockfile");
                for (int free = 0; free < 10; free = InUse(windowLock) ? 0 : free + 1) Thread.Sleep(500);
            }
            catch (Exception e) { Say("GestureFlow could not start.\n\n" + e.Message); }
            finally { if (server != null && !server.HasExited) { server.StandardInput.Close(); if (!server.WaitForExit(4000)) server.Kill(); } }
        }
    }

    static bool Ready()
    {
        try
        {
            var r = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:5210/api/health"); r.Timeout = 1000; r.Proxy = null;
            using (var a = (HttpWebResponse)r.GetResponse()) using (var t = new StreamReader(a.GetResponseStream())) return t.ReadToEnd().Contains("gestureflow");
        }
        catch { return false; }
    }

    static bool InUse(string file)
    {
        try { using (new FileStream(file, FileMode.Open, FileAccess.ReadWrite, FileShare.None)) return false; }
        catch (FileNotFoundException) { return false; }
        catch (DirectoryNotFoundException) { return false; }
        catch { return true; }
    }

    static string FindBrowser()
    {
        string[] names = { @"Microsoft\Edge\Application\msedge.exe", @"Google\Chrome\Application\chrome.exe" };
        string[] places = { Environment.GetEnvironmentVariable("ProgramFiles(x86)"), Environment.GetEnvironmentVariable("ProgramW6432"), Environment.GetEnvironmentVariable("ProgramFiles"), Environment.GetEnvironmentVariable("LOCALAPPDATA") };
        foreach (string n in names) foreach (string p in places) if (!string.IsNullOrEmpty(p) && File.Exists(Path.Combine(p, n))) return Path.Combine(p, n);
        return null;
    }

    static void Say(string text) { MessageBox.Show(text, "GestureFlow", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
}
