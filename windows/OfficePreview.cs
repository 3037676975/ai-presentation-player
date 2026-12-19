using System;
using System.IO;
using System.IO.Compression;
using System.Threading;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using Microsoft.Web.WebView2.Core;

// Only the trusted top-level player can pass a File chosen by the user.
// No request accepts a path string, a URL, or a file from an embedded slide.
internal sealed class OfficePreview
{
    readonly PlayerWindow window;
    readonly CoreWebView2 web;
    readonly string origin;
    int rendering;

    internal OfficePreview(PlayerWindow owner, CoreWebView2 core, Uri page)
    {
        window = owner;
        web = core;
        origin = page.AbsoluteUri;
        web.WebMessageReceived += Receive;
    }

    void Receive(object sender, CoreWebView2WebMessageReceivedEventArgs args)
    {
        if (args.Source != origin || web.Source != origin) return;
        string request;
        try { request = args.TryGetWebMessageAsString(); } catch { return; }
        if (request == null || !Regex.IsMatch(request, @"^pptx:[a-f0-9]{24}$")) return;
        Action<string> reply = text => {
            if (!window.IsDisposed && web.Source == origin)
                web.PostWebMessageAsString(request + "|" + text);
        };
        try {
            object selected = null;
            foreach (object item in args.AdditionalObjects) {
                if (selected != null) throw new InvalidDataException();
                selected = item;
            }
            var file = selected as FileInfo;
            var browserFile = selected as CoreWebView2File;
            if (file == null && browserFile != null && !String.IsNullOrEmpty(browserFile.Path))
                file = new FileInfo(browserFile.Path);
            if (file == null || !String.Equals(file.Extension,".pptx",StringComparison.OrdinalIgnoreCase)
                || file.FullName.StartsWith(@"\\") || !file.Exists || file.Length > 100L*1024*1024
                || Type.GetTypeFromProgID("PowerPoint.Application") == null) {
                reply("unavailable"); return;
            }
            if (Interlocked.CompareExchange(ref rendering,1,0) != 0) { reply("busy"); return; }
            string filename = file.FullName;
            Thread worker = new Thread(new ThreadStart(delegate {
                string result = "failed";
                try {
                    Render(filename, msg => {
                        if (window.IsDisposed) throw new OperationCanceledException();
                        window.Invoke(new Action(delegate { reply(msg); }));
                    });
                    result = "done";
                } catch (Exception) { /* Keep source paths and COM errors out of slide data. */ }
                finally {
                    Interlocked.Exchange(ref rendering,0);
                    try { window.BeginInvoke(new Action(delegate { reply(result); })); }
                    catch (InvalidOperationException) { }
                }
            }));
            worker.IsBackground = true;
            worker.SetApartmentState(ApartmentState.STA);
            try { worker.Start(); } catch { Interlocked.Exchange(ref rendering,0); throw; }
        } catch { reply("failed"); }
    }

    static void CheckPackage(string filename)
    {
        using (var stream = new FileStream(filename,FileMode.Open,FileAccess.Read,FileShare.ReadWrite | FileShare.Delete))
        using (var zip = new ZipArchive(stream,ZipArchiveMode.Read)) {
            if (zip.Entries.Count > 12000 || zip.GetEntry("ppt/presentation.xml") == null)
                throw new InvalidDataException();
            long size=0;
            foreach (var entry in zip.Entries) {
                if (entry.Length > 240L*1024*1024 - size ||
                    entry.FullName.EndsWith("vbaProject.bin",StringComparison.OrdinalIgnoreCase))
                    throw new InvalidDataException();
                size += entry.Length;
            }
        }
    }

    static void Release(object obj)
    {
        try { if (obj != null && Marshal.IsComObject(obj)) Marshal.ReleaseComObject(obj); }
        catch (InvalidComObjectException) { }
    }

    static void Render(string filename, Action<string> deliver)
    {
        CheckPackage(filename);
        string work = Path.Combine(Path.GetTempPath(),"AIPresentation-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(work);
        dynamic app=null, presentations=null, deck=null, slides=null, setup=null;
        try {
            app=Activator.CreateInstance(Type.GetTypeFromProgID("PowerPoint.Application",true));
            presentations=app.Presentations;
            object oldSecurity=app.AutomationSecurity;
            try {
                app.AutomationSecurity=3; // msoAutomationSecurityForceDisable
                // Read-only, untitled copy, no editor window. Never modify an open source deck.
                deck=presentations.Open(filename,-1,-1,0);
            } finally { app.AutomationSecurity=oldSecurity; }
            slides=deck.Slides;
            int count=slides.Count;
            setup=deck.PageSetup;
            double width=setup.SlideWidth,height=setup.SlideHeight;
            if(count<1 || count>150 || width<=0 || height<=0 || width/height<.2 || width/height>5)
                throw new InvalidDataException();
            int edge=count<=24 ? 2560 : 1920;
            int w=(int)Math.Round(edge*width/Math.Max(width,height));
            int h=(int)Math.Round(edge*height/Math.Max(width,height));
            long total=0;
            for(int i=1;i<=count;i++) {
                string path=Path.Combine(work,i.ToString()+".png");
                dynamic slide=null;
                try {
                    slide=slides[i];
                    slide.Export(path,"PNG",w,h);
                } finally { Release((object)slide); }
                long bytes = new FileInfo(path).Length;
                if (bytes<=0 || bytes>24*1024*1024 || (total+=bytes)>320L*1024*1024)
                    throw new InvalidDataException();
                string payload=Convert.ToBase64String(File.ReadAllBytes(path));
                File.Delete(path);
                deliver("slide|"+i+"|"+count+"|"+w+"|"+h+"|"+payload);
            }
        } finally {
            Release((object)setup);
            Release((object)slides);
            // Release the automation object without quitting another PowerPoint session.
            try { if (deck!=null) deck.Close(); } catch { }
            Release((object)deck);
            Release((object)presentations);
            Release((object)app);
            try { Directory.Delete(work,true); } catch { }
        }
    }
}
