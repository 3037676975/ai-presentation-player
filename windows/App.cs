using System;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Security.Cryptography;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("AI 演示实验室")]
[assembly: AssemblyProduct("AI Presentation Player")]
[assembly: AssemblyVersion("0.1.0.0")]

internal static class Program
{
    internal const string Name = "AI 演示实验室";
    internal static readonly string Root = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "AIPresentationLab", "Player");
    internal static bool Testing;
    internal static int Code = 1;

    static byte[] Resource(string name)
    {
        using (Stream input = Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
        using (MemoryStream output = new MemoryStream())
        {
            if (input == null) throw new FileNotFoundException(name);
            input.CopyTo(output);
            return output.ToArray();
        }
    }

    static Assembly Resolve(object sender, ResolveEventArgs args)
    {
        string name = new AssemblyName(args.Name).Name;
        if (name == "Microsoft.Web.WebView2.Core" || name == "Microsoft.Web.WebView2.WinForms")
            return Assembly.Load(Resource(name + ".dll"));
        return null;
    }

    // A new player build uses a different directory. Never write to the install folder.
    internal static string Extract(string name)
    {
        byte[] bytes = Resource(name);
        using (SHA256 sha = SHA256.Create())
        {
            string key = BitConverter.ToString(sha.ComputeHash(bytes)).Replace("-", "");
            string dir = Path.Combine(Root, "runtime", key.Substring(0, 24));
            Directory.CreateDirectory(dir);
            string path = Path.Combine(dir, name);
            if (File.Exists(path) && BitConverter.ToString(sha.ComputeHash(File.ReadAllBytes(path))).Replace("-", "") == key)
                return path;
            string tmp = Path.Combine(dir, Path.GetRandomFileName());
            try {
                File.WriteAllBytes(tmp, bytes);
                if (File.Exists(path)) File.Replace(tmp, path, null);
                else File.Move(tmp, path);
            }
            catch (IOException) {
                if (!File.Exists(path) || BitConverter.ToString(sha.ComputeHash(File.ReadAllBytes(path))).Replace("-", "") != key) throw;
            }
            finally { if (File.Exists(tmp)) File.Delete(tmp); }
            return path;
        }
    }

    internal static void Fail(Exception ex)
    {
        Code = 1;
        if (Testing) File.WriteAllText("smoke-error.log", ex.ToString());
        else MessageBox.Show("无法启动播放器。请确认已安装 Microsoft Edge WebView2 运行时，且当前账户可写入本地应用数据目录。\n\n" +
            ex.Message, Name, MessageBoxButtons.OK, MessageBoxIcon.Error);
    }

    [STAThread]
    static int Main(string[] args)
    {
        Testing = Array.IndexOf(args, "--smoke-test") >= 0;
        AppDomain.CurrentDomain.AssemblyResolve += Resolve;
        try {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Start();
        } catch (Exception ex) { Fail(ex); }
        return Code;
    }
    [MethodImpl(MethodImplOptions.NoInlining)]
    static void Start() { Application.Run(new PlayerWindow()); }
}

internal sealed class PlayerWindow : Form
{
    readonly WebView2 view = new WebView2();
    Rectangle previousBounds;
    FormWindowState previousState;
    bool presenting;

    internal PlayerWindow()
    {
        Text = Program.Name;
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        BackColor = Color.White;
        StartPosition = FormStartPosition.CenterScreen;
        MinimumSize = new Size(640, 450);
        Rectangle area = Screen.PrimaryScreen.WorkingArea;
        ClientSize = new Size(Math.Min(1480, (int)(area.Width * 0.91)), Math.Min(920, (int)(area.Height * 0.88)));
        if (area.Width <= 1440 || area.Height <= 880) WindowState = FormWindowState.Maximized;
        Controls.Add(view);
        view.Dock = DockStyle.Fill;
        Shown += Initialize;
    }

    void ToggleFullscreen(bool full)
    {
        if (presenting == full) return;
        presenting = full;
        if (full) {
            Rectangle screen = Screen.FromControl(this).Bounds;
            previousState = WindowState;
            previousBounds = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
            WindowState = FormWindowState.Normal;
            FormBorderStyle = FormBorderStyle.None;
            Bounds = screen;
        } else {
            FormBorderStyle = FormBorderStyle.Sizable;
            Bounds = previousBounds;
            WindowState = previousState;
        }
    }

    async void Initialize(object sender, EventArgs args)
    {
        try {
            string page = Program.Extract("Player.html");
            string loader = Program.Extract("WebView2Loader.dll");
            CoreWebView2Environment.SetLoaderDllFolderPath(Path.GetDirectoryName(loader));
            CoreWebView2Environment env = await CoreWebView2Environment.CreateAsync(
                null, Path.Combine(Program.Root, "Profile"), null);
            await view.EnsureCoreWebView2Async(env);
            CoreWebView2 core = view.CoreWebView2;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.AreBrowserAcceleratorKeysEnabled = false;
            core.Settings.IsZoomControlEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.IsWebMessageEnabled = false;
            core.NewWindowRequested += (s,e) => { e.Handled = true; };
            core.PermissionRequested += (s,e) => { e.State = CoreWebView2PermissionState.Deny; };
            core.ContainsFullScreenElementChanged += (s,e) => ToggleFullscreen(core.ContainsFullScreenElement);
            Uri allowed = new Uri(page);
            core.NavigationStarting += (s,e) => { if (new Uri(e.Uri) != allowed) e.Cancel = true; };
            core.DownloadStarting += (s,e) => {
                if (!e.DownloadOperation.Uri.StartsWith("blob:", StringComparison.OrdinalIgnoreCase)) {
                    e.Cancel = true;
                    return;
                }
                CoreWebView2Deferral wait = e.GetDeferral();
                BeginInvoke(new Action(delegate {
                    try {
                        using (SaveFileDialog save = new SaveFileDialog()) {
                            save.FileName = Path.GetFileName(e.ResultFilePath);
                            save.Filter = "演示文档 (*.html)|*.html";
                            save.DefaultExt = "html";
                            save.OverwritePrompt = true;
                            if (save.ShowDialog(this) == DialogResult.OK &&
                                Path.GetExtension(save.FileName).Equals(".html", StringComparison.OrdinalIgnoreCase)) {
                                e.ResultFilePath = save.FileName;
                                e.Handled = true;
                            } else e.Cancel = true;
                        }
                    } finally { wait.Complete(); }
                }));
            };
            core.NavigationCompleted += async (s,e) => {
                try {
                    if (!e.IsSuccess) throw new IOException(e.WebErrorStatus.ToString());
                    if (Program.Testing) {
                        string result = await core.ExecuteScriptAsync(
                            @"(() => {
                                const total = document.querySelectorAll('.thumb').length;
                                const visible = document.querySelector('#stage').clientWidth > 200;
                                document.querySelector('#next').click();
                                const next = document.querySelector('#pos').textContent.startsWith('2');
                                document.querySelector('#prev').click();
                                const loaded = document.querySelector('#stage img').naturalWidth > 500;
                                return [total,visible,next,loaded];
                            })()");
                        if (result != "[3,true,true,true]") throw new Exception("UI test: " + result);
                        Program.Code = 0;
                        Close();
                    } else { Program.Code = 0; view.Focus(); }
                } catch (Exception ex) { Program.Fail(ex); Close(); }
            };
            core.Navigate(allowed.AbsoluteUri);
        } catch (Exception ex) { Program.Fail(ex); Close(); }
    }
}
