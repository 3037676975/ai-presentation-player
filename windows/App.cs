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
[assembly: AssemblyVersion("0.5.0.0")]

internal static class Program
{
    internal const string Name = "AI 演示实验室";
    internal static readonly string Root = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "AIPresentationLab", "Player");
    internal static bool Testing, TestRestart;
    internal static int Code = 1;

    internal static byte[] Resource(string name)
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
        TestRestart = Testing && Array.IndexOf(args, "--verify-resume") >= 0;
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
        if (Program.Testing) {
            WindowState = FormWindowState.Normal;
            ClientSize = new Size(1585, 992);
        }
        Controls.Add(view);
        view.Dock = DockStyle.Fill;
        Shown += Initialize;
    }

    Form speaker;
    WebView2 consoleView;
    string speakerScreen, audienceScreen;
    void EndSpeaker()
    {
        if (speaker != null) speaker.Close();
    }
    protected override void WndProc(ref Message m)
    {
        if (m.Msg == 0x007E && speaker != null) {
            speaker.Hide();
            BeginInvoke(new Action(EndSpeaker));
        }
        base.WndProc(ref m);
    }
    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        EndSpeaker();
        base.OnFormClosing(e);
    }
    async void OpenSpeaker(CoreWebView2Environment env, Uri allowed, string folder)
    {
        if (speaker != null) return;
        Screen external = Array.Find(Screen.AllScreens, s => !s.Primary);
        if (external == null) {
            view.CoreWebView2.PostWebMessageAsString("single"); return;
        }
        var window = new Form { Text = "演示者视图", StartPosition = FormStartPosition.Manual,
            FormBorderStyle = FormBorderStyle.None, BackColor = Color.Black, Bounds = Screen.PrimaryScreen.Bounds };
        var web = new WebView2 { Dock = DockStyle.Fill };
        speaker = window; consoleView = web;
        window.Controls.Add(web);
        speakerScreen = Screen.PrimaryScreen.DeviceName;
        audienceScreen = external.DeviceName;
        window.FormClosed += (sender,args) => {
            if (speaker != window) return;
            speaker = null; consoleView = null;
            if (!view.IsDisposed) view.CoreWebView2.PostWebMessageAsString("closed");
        };
        try {
            // Create the control without displaying any notes until both displays are verified.
            window.Opacity=0;window.ShowInTaskbar=false;window.Show();
            web.CreateControl();
            await web.EnsureCoreWebView2Async(env);
            if (speaker != window) return;
            var peer = web.CoreWebView2;
            peer.Settings.AreDefaultContextMenusEnabled = false;
            peer.Settings.AreDevToolsEnabled = false;
            peer.Settings.AreBrowserAcceleratorKeysEnabled = false;
            peer.SetVirtualHostNameToFolderMapping(allowed.Host, folder, CoreWebView2HostResourceAccessKind.Deny);
            peer.NewWindowRequested += (s,e) => {e.Handled=true;};
            peer.PermissionRequested += (s,e) => {e.State=CoreWebView2PermissionState.Deny;};
            peer.NavigationStarting += (s,e) => { if (e.Uri != allowed.AbsoluteUri) e.Cancel=true; };
            peer.DownloadStarting += (s,e) => {e.Cancel=true;};
            peer.WebMessageReceived += (s,e) => {
                if (speaker != window || e.Source != allowed.AbsoluteUri) return;
                string key = e.TryGetWebMessageAsString();
                if (key == "ready") {
                    if (!presenting || !PositionSpeaker()) { EndSpeaker(); return; }
                }
                if (key=="ready" || key=="forward" || key=="back" || key=="exit" || key=="black" ||
                    key=="timer" || key=="swap" || key=="close")
                    view.CoreWebView2.PostWebMessageAsString(key);
            };
            await peer.AddScriptToExecuteOnDocumentCreatedAsync("if(self===top)window.speakerHost=true;");
            if (speaker == window) peer.Navigate(allowed.AbsoluteUri);
        } catch { if (speaker == window) EndSpeaker(); }
    }
    bool PositionSpeaker()
    {
        Screen a=Array.Find(Screen.AllScreens,s=>s.DeviceName==audienceScreen);
        Screen b=Array.Find(Screen.AllScreens,s=>s.DeviceName==speakerScreen);
        if (a==null || b==null || a.Bounds.IntersectsWith(b.Bounds)) return false;
        speaker.Hide();
        Bounds=a.Bounds;
        speaker.Bounds=b.Bounds;
        speaker.Opacity=1; speaker.Show();
        consoleView.Focus();
        return true;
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
            EndSpeaker();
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
            core.Settings.IsWebMessageEnabled = true;
            core.NewWindowRequested += (s,e) => { e.Handled = true; };
            core.PermissionRequested += (s,e) => { e.State = CoreWebView2PermissionState.Deny; };
            core.ContainsFullScreenElementChanged += (s,e) => ToggleFullscreen(core.ContainsFullScreenElement);
            // A stable, local WebView2 origin keeps IndexedDB usable after an upgrade.
            string host = Program.Testing ? "test.presentation.invalid" : "local.presentation.invalid";
            core.SetVirtualHostNameToFolderMapping(host, Path.GetDirectoryName(page),
                CoreWebView2HostResourceAccessKind.Deny);
            Uri allowed = new Uri("https://" + host + "/Player.html");
            core.WebMessageReceived += (s,e) => {
                if (e.Source != allowed.AbsoluteUri) return;
                string json=e.WebMessageAsJson;
                if (json.StartsWith("{",StringComparison.Ordinal)) {
                    if (presenting && consoleView!=null && consoleView.CoreWebView2!=null)
                        consoleView.CoreWebView2.PostWebMessageAsJson(json);
                    return;
                }
                if (json=="\"open\"") OpenSpeaker(env,allowed,Path.GetDirectoryName(page));
                if (json=="\"close\"") EndSpeaker();
                if (json=="\"swap\"" && speaker!=null && presenting) {
                    string temp=speakerScreen; speakerScreen=audienceScreen; audienceScreen=temp;
                    if(!PositionSpeaker()) EndSpeaker();
                }
            };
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
                        await System.Threading.Tasks.Task.Delay(400);
                        using (FileStream stream = File.Create("preview.jpg")) {
                            await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Jpeg, stream);
                        }
                        if (Program.TestRestart) await core.ExecuteScriptAsync("window.verifyRestart = true");
                        await core.ExecuteScriptAsync(System.Text.Encoding.UTF8.GetString(Program.Resource("smoke.js")));
                        string result = "null";
                        for (int i=0; i<350 && result=="null"; i++) {
                            await System.Threading.Tasks.Task.Delay(100);
                            result = await core.ExecuteScriptAsync("document.body.dataset.testResult || null");
                        }
                        if (result != "\"passed\"") throw new Exception("UI test: " + result);
                        Program.Code = 0;
                        Close();
                    } else { Program.Code = 0; view.Focus(); }
                } catch (Exception ex) { Program.Fail(ex); Close(); }
            };
            core.Navigate(allowed.AbsoluteUri);
        } catch (Exception ex) { Program.Fail(ex); Close(); }
    }
}
