using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;
[assembly: AssemblyTitle("DIYexpress")]
[assembly: AssemblyProduct("DIYexpress")]
[assembly: AssemblyVersion("4.0.2.3")]
[assembly: AssemblyFileVersion("4.0.2.3")]

internal static class Launcher {
    private static string Local(string en, string pt, string es) {
        string lang = System.Globalization.CultureInfo.CurrentUICulture.TwoLetterISOLanguageName;
        return lang == "pt" ? pt : lang == "es" ? es : en;
    }

    private static void Unpack(string folder) {
        using (var input = Assembly.GetExecutingAssembly().GetManifestResourceStream("app.zip"))
        using (var zip = new ZipArchive(input, ZipArchiveMode.Read)) {
            foreach (var entry in zip.Entries) {
                string path = Path.GetFullPath(Path.Combine(folder, entry.FullName));
                if (!path.StartsWith(folder + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
                    throw new InvalidDataException();
                Directory.CreateDirectory(Path.GetDirectoryName(path));
                using (var output = new FileStream(path, FileMode.CreateNew, FileAccess.Write))
                using (var src = entry.Open()) src.CopyTo(output);
            }
        }
    }

    private static void Stop(Process node) {
        if (!node.HasExited) {
            try { node.StandardInput.WriteLine("stop"); node.StandardInput.Flush(); } catch (IOException) {}
        }
    }

    private static int Start(string folder, bool test) {
        var info = new ProcessStartInfo(Path.Combine(folder, "node.exe"),
            test ? "windows\\self-test.cjs" : "windows\\start.cjs");
        info.WorkingDirectory = folder;
        info.UseShellExecute = false;
        info.CreateNoWindow = true;
        info.RedirectStandardInput = true;
        info.RedirectStandardOutput = true;
        foreach (string name in new string[] {"NODE_OPTIONS","NODE_PATH","NODE_EXTRA_CA_CERTS","DIYEXPRESS_GATEWAY_BIN","CHROME_PATH","DIYEXPRESS_MOBILE_ORIGIN","DIYEXPRESS_MOBILE_PORT"})
            info.EnvironmentVariables.Remove(name);
        info.EnvironmentVariables["PATH"] = folder + ";" + info.EnvironmentVariables["PATH"];
        using (Process node = Process.Start(info)) {
            if (test) {
                if (!node.WaitForExit(100000)) { node.Kill(); return 98; }
                return node.ExitCode;
            }
            string line = node.StandardOutput.ReadLine();
            if (line == null || !Regex.IsMatch(line, @"^OPEN http://127\.0\.0\.1:[0-9]{1,5}/$")) {
                Stop(node);
                throw new InvalidOperationException();
            }
            string url = line.Substring(5);
            using (var tray = new NotifyIcon())
            using (var menu = new ContextMenuStrip())
            using (var timer = new System.Windows.Forms.Timer()) {
                EventHandler open = delegate {
                    try { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); }
                    catch { MessageBox.Show(url, "DIYexpress"); }
                };
                tray.Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
                tray.Text = "DIYexpress 4.0.2 R3";
                tray.DoubleClick += open;
                menu.Items.Add(Local("Open", "Abrir", "Abrir"), null, open);
                menu.Items.Add(Local("Quit", "Sair", "Salir"), null, delegate { Stop(node); });
                tray.ContextMenuStrip = menu;
                tray.Visible = true;
                timer.Interval = 450;
                timer.Tick += delegate { if (node.HasExited) Application.ExitThread(); };
                timer.Start();
                open(null, EventArgs.Empty);
                Application.Run();
                tray.Visible = false;
                return node.ExitCode;
            }
        }
    }

    [STAThread]
    private static int Main(string[] args) {
        bool test = args.Length == 1 && args[0] == "--self-test";
        if (args.Length != 0 && !test) return 2;
        bool first;
        using (var mutex = new Mutex(true, "Local\\DIYexpress.QuoteLauncher.402" + (test ? ".test" : ""), out first)) {
            if (!first) {
                if (!test) MessageBox.Show(Local("Open DIYexpress from the Windows tray.", "Abra o DIYexpress pela bandeja do Windows.", "Abre DIYexpress desde la bandeja de Windows."), "DIYexpress");
                return 3;
            }
            string dir = Path.Combine(Path.GetTempPath(), "DIYexpress-" + Guid.NewGuid().ToString("N"));
            try {
                Application.EnableVisualStyles();
                Directory.CreateDirectory(dir);
                Unpack(dir);
                return Start(dir, test);
            } catch {
                if (!test) MessageBox.Show(Local("Unable to start. Verify the download and disk space.", "Não foi possível iniciar. Confira o download e o espaço em disco.", "No se pudo iniciar. Comprueba la descarga y el espacio en disco."), "DIYexpress");
                return 1;
            } finally {
                for (int i = 0; i < 5 && Directory.Exists(dir); i++) {
                    try { Directory.Delete(dir, true); } catch (IOException) { Thread.Sleep(300); }
                    catch (UnauthorizedAccessException) { Thread.Sleep(300); }
                }
            }
        }
    }
}
