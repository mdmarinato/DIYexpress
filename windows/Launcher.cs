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
[assembly: AssemblyVersion("4.0.2.6")]
[assembly: AssemblyFileVersion("4.0.2.6")]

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
        if (node.HasExited) return;
        // Signal EOF as well as the command. Do not wait for the child on
        // the UI thread or hold its input open while it finishes saving.
        try { using (var input = node.StandardInput) input.WriteLine("stop"); }
        catch (IOException) {}
        catch (InvalidOperationException) {}
    }

    private enum Mode { Normal, OfflineTest, TrayTest }

    private static int Start(string folder, Mode mode, EventWaitHandle reopen) {
        bool test = mode == Mode.OfflineTest;
        bool exerciseTray = mode == Mode.TrayTest;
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
        if (exerciseTray) info.EnvironmentVariables["LOCALAPPDATA"] = folder;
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
                bool closing = false;
                EventHandler open = delegate {
                    if (closing || exerciseTray || node.HasExited) return;
                    try { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); }
                    catch { MessageBox.Show(url, "DIYexpress"); }
                };
                tray.Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
                tray.Text = "DIYexpress 4.0.2 R6";
                tray.DoubleClick += open;
                menu.Items.Add(Local("Open", "Abrir", "Abrir"), null, open);
                var quit = menu.Items.Add(Local("Quit", "Sair", "Salir"), null, delegate {
                    if (closing) return;
                    closing = true;
                    tray.Text = Local("Closing DIYexpress...", "Encerrando o DIYexpress...", "Cerrando DIYexpress...");
                    foreach (ToolStripItem item in menu.Items) item.Enabled = false;
                    Stop(node);
                });
                tray.ContextMenuStrip = menu;
                tray.Visible = true;
                var elapsed = Stopwatch.StartNew();
                timer.Interval = 200;
                timer.Tick += delegate {
                    if (node.HasExited) { Application.ExitThread(); return; }
                    if (exerciseTray) {
                        // Exercise the real menu callback, message loop and stdin
                        // pipe without opening a browser or accessing user data.
                        if (!closing) quit.PerformClick();
                        else if (elapsed.ElapsedMilliseconds > 10000) {
                            if (!node.HasExited) node.Kill();
                            Application.ExitThread();
                        }
                    } else if (!closing && reopen.WaitOne(0)) open(null, EventArgs.Empty);
                };
                timer.Start();
                open(null, EventArgs.Empty);
                Application.Run();
                tray.Visible = false;
                if (exerciseTray && (!closing || elapsed.ElapsedMilliseconds > 10000)) return 97;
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
            const string signal = "Local\\DIYexpress.QuoteLauncher.402.Reopen";
            if (!first) {
                if (test) return 3;
                EventWaitHandle running;
                if (EventWaitHandle.TryOpenExisting(signal, out running)) {
                    using (running) running.Set();
                    return 0;
                }
                MessageBox.Show(Local("DIYexpress is already running. Use Quit in the Windows panel before changing versions.", "O DIYexpress já está aberto. Use Sair na aba DIYexpress · Windows antes de trocar de versão.", "DIYexpress ya está abierto. Pulsa Salir en el panel de Windows antes de cambiar de versión."), "DIYexpress");
                return 3;
            }
            string dir = Path.Combine(Path.GetTempPath(), "DIYexpress-" + Guid.NewGuid().ToString("N"));
            try {
                Application.EnableVisualStyles();
                Directory.CreateDirectory(dir);
                using (var reopen = new EventWaitHandle(false, EventResetMode.AutoReset, signal + (test ? ".test" : ""))) {
                    Unpack(dir);
                    if (!test) return Start(dir, Mode.Normal, reopen);
                    int result = Start(dir, Mode.OfflineTest, reopen);
                    if (result != 0) return result;
                    return Start(dir, Mode.TrayTest, reopen);
                }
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
