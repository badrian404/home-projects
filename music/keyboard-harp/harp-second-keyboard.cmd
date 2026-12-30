/* 2>nul & @echo off
rem  Keyboard Harp: play the harp on a second keyboard (Windows 10 and 11, 64-bit)
rem
rem  Double-click this file. It builds a small program from the readable source below, using the
rem  compiler that comes with Windows, and starts it. The program explains itself and asks first.
rem  Source: https://github.com/badrian404/home-projects/tree/main/music/keyboard-harp
setlocal
title Keyboard Harp
set "CSC=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
set "DIR=%LOCALAPPDATA%\KeyboardHarp"
set "EXE=%DIR%\HarpKeyboard.exe"
if not exist "%CSC%" (
  echo This needs 64-bit Windows 10 or 11.
  pause
  exit /b 1
)
if not exist "%DIR%" mkdir "%DIR%"
echo Starting Keyboard Harp...
"%CSC%" /nologo /target:winexe /platform:x64 /optimize /codepage:65001 "/out:%EXE%.new" "%~f0" > "%DIR%\build.txt" 2>&1
if errorlevel 1 (
  type "%DIR%\build.txt"
  pause
  exit /b 1
)
rem  Close an older copy first, so this one can take its place
taskkill /im HarpKeyboard.exe >nul 2>nul
set TRIES=0
:replace
move /y "%EXE%.new" "%EXE%" >nul 2>nul
if not exist "%EXE%.new" goto run
set /a TRIES+=1
if %TRIES%==5 taskkill /f /im HarpKeyboard.exe >nul 2>nul
if %TRIES%==10 (
  echo Could not update the program. Close the Keyboard Harp window, then open this file again.
  pause
  exit /b 1
)
ping -n 2 127.0.0.1 >nul
goto replace
:run
start "" "%EXE%"
exit /b
*/

// One USB keyboard plays only the harp page; every other keyboard is left alone.
//
// usbipd-win (free, open source, Microsoft-signed drivers) can take one USB device away from
// Windows for as long as a client is connected to it, and gives it back when the client leaves.
// This program is that client. It reads the keyboard and passes key positions to the harp page
// over a WebSocket that only this computer can reach. Keys are not stored or sent anywhere else.
//
// Written for the C# 5 compiler built into Windows.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

[assembly: AssemblyTitle("Keyboard Harp: second keyboard")]
[assembly: AssemblyProduct("Keyboard Harp")]

static class Program
{
    public const string HarpPage = "https://badrian404.github.io/home-projects/music/keyboard-harp/";
    public static readonly string Folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "KeyboardHarp");
    static readonly bool Polish = CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "pl";
    public static string T(string en, string pl) { return Polish ? pl : en; }

    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();

    [STAThread]
    static int Main(string[] args)
    {
        if (args.Length == 3 && args[0] == "--setup") return Usbipd.Setup(args[1], args[2]);
        if (args.Length == 1 && args[0] == "--remove") return Usbipd.Remove();
        bool first;
        using (new Mutex(true, "KeyboardHarpSecondKeyboard", out first))
        {
            if (!first)
            {
                MessageBox.Show(T("Keyboard Harp is already open. Look for it on the taskbar.", "Harfa klawiaturowa jest już otwarta. Poszukaj jej na pasku zadań."), "Keyboard Harp");
                return 0;
            }
            try { SetProcessDPIAware(); } catch (EntryPointNotFoundException) { }
            Application.EnableVisualStyles();
            Application.Run(new Window());
        }
        return 0;
    }
}

// ---------- the window ----------
class Window : Form
{
    static string T(string en, string pl) { return Program.T(en, pl); }
    readonly Label heading = new Label(), body = new Label();
    readonly FlowLayoutPanel buttons = new FlowLayoutPanel();
    readonly string saved = Path.Combine(Program.Folder, "keyboard.txt");
    int step;                 // 1: waiting for the main keyboard, 2: waiting for the harp keyboard
    string mainKeyboard, pressed;
    string harpKeyboard;      // Windows' ID of the USB device
    Link link;
    PageServer server;

    public Window()
    {
        Text = "Keyboard Harp";
        Font = new Font("Segoe UI", 11f);
        BackColor = Color.White;
        AutoScaleMode = AutoScaleMode.Dpi;
        FormBorderStyle = FormBorderStyle.FixedSingle;
        MaximizeBox = false;
        StartPosition = FormStartPosition.CenterScreen;
        AutoSize = true;
        AutoSizeMode = AutoSizeMode.GrowAndShrink;
        float k; using (Graphics g = CreateGraphics()) k = g.DpiX / 96f;
        int w = (int)(460 * k), p = (int)(24 * k);
        var stack = new FlowLayoutPanel();
        stack.FlowDirection = FlowDirection.TopDown; stack.WrapContents = false;
        stack.AutoSize = true; stack.AutoSizeMode = AutoSizeMode.GrowAndShrink; stack.Padding = new Padding(p);
        heading.Font = new Font("Segoe UI", 16f, FontStyle.Bold);
        foreach (Label l in new[] { heading, body })
        {
            l.AutoSize = true; l.MinimumSize = new Size(w, 0); l.MaximumSize = new Size(w, 0);
            l.Margin = new Padding(0, 0, 0, p / 2); stack.Controls.Add(l);
        }
        buttons.AutoSize = true; buttons.AutoSizeMode = AutoSizeMode.GrowAndShrink; buttons.Margin = new Padding(0, p / 4, 0, 0);
        buttons.MaximumSize = new Size(w, 0);
        stack.Controls.Add(buttons);
        Controls.Add(stack);

        try { if (File.Exists(saved)) harpKeyboard = File.ReadAllText(saved).Trim(); } catch (IOException) { }
        if (!string.IsNullOrEmpty(harpKeyboard) && Usbipd.Installed) Play(); else Welcome();
    }

    void Show(string title, string text, params object[] labelsAndActions)
    {
        heading.Text = title; body.Text = text;
        while (buttons.Controls.Count > 0) buttons.Controls[0].Dispose();
        for (int i = 0; i < labelsAndActions.Length; i += 2)
        {
            var b = new Button(); var act = (Action)labelsAndActions[i + 1];
            b.Text = (string)labelsAndActions[i]; b.AutoSize = true; b.Padding = new Padding(8, 4, 8, 4); b.Margin = new Padding(0, 0, 10, 6);
            b.Click += delegate { act(); };
            buttons.Controls.Add(b);
            if (i == 0) ActiveControl = b;
        }
    }

    void Later(Action a) { try { BeginInvoke(a); } catch (InvalidOperationException) { } }   // the window may be closing

    void Background(Action a) { var t = new Thread(() => a()); t.IsBackground = true; t.Start(); }

    void Welcome()
    {
        Show(T("Play the harp on a second keyboard", "Graj na harfie na drugiej klawiaturze"),
            Usbipd.Installed
            ? T("One USB keyboard will play only the harp while it's connected. Your main keyboard keeps working as usual.\n\nWindows will ask you to approve this once. Your key presses are never saved or sent online.",
                "Jedna klawiatura USB będzie grać tylko na harfie, gdy jest połączona. Główna klawiatura działa jak zwykle.\n\nWindows raz poprosi o zgodę. Naciśnięcia klawiszy nie są zapisywane ani wysyłane do internetu.")
            : T("One USB keyboard will play only the harp while it's connected. Your main keyboard keeps working as usual.\n\nThis installs usbipd-win, a free open-source tool (4.5 MB) that lets one program use one USB device. Windows will ask you to approve it once. You can remove it from this window.\n\nYour key presses are never saved or sent online.",
                "Jedna klawiatura USB będzie grać tylko na harfie, gdy jest połączona. Główna klawiatura działa jak zwykle.\n\nZostanie zainstalowany usbipd-win, darmowy program open source (4,5 MB), który pozwala jednemu programowi używać jednego urządzenia USB. Windows raz poprosi o zgodę. Możesz go usunąć w tym oknie.\n\nNaciśnięcia klawiszy nie są zapisywane ani wysyłane do internetu."),
            T("Allow and continue", "Zezwól i kontynuuj"), (Action)ChooseMain,
            T("Cancel", "Anuluj"), (Action)Close);
    }

    // Asking for the main keyboard first means it can't be taken by mistake.
    void ChooseMain()
    {
        if (server != null) { server.Stop(); server = null; }
        if (link != null) { link.Stop(); link = null; }
        if (!RawKeyboard.Listen(Handle)) { Problem(T("Windows didn't let this program detect keyboards.", "Windows nie pozwolił wykryć klawiatur.")); return; }
        mainKeyboard = pressed = null; step = 1;
        Show(T("Press Space on your main keyboard", "Naciśnij spację na głównej klawiaturze"),
             T("Use the one you want to keep for typing.", "Na tej, na której chcesz dalej pisać."));
    }

    protected override void WndProc(ref Message m)
    {
        if (m.Msg == 0x00FF && step > 0)
        {
            bool up; string device = RawKeyboard.Space(m.LParam, out up);
            if (device != null && !up) pressed = device;
            else if (device != null && device == pressed) { pressed = null; Later(() => Picked(device)); }
        }
        base.WndProc(ref m);
    }

    void Picked(string device)
    {
        if (step == 1)
        {
            mainKeyboard = device; step = 2;
            Show(T("Now press Space on the harp keyboard", "Teraz naciśnij spację na klawiaturze harfy"),
                 T("Use the other keyboard, the one that should play the harp.", "Na tej drugiej, która ma grać na harfie."));
            return;
        }
        if (step != 2) return;
        string a = RawKeyboard.UsbDevice(mainKeyboard), b = RawKeyboard.UsbDevice(device);
        if (device == mainKeyboard || (b != null && b == a))
        {
            body.Text = T("That's your main keyboard. Press Space on the other one.\n\nIf you did, both keyboards share one wireless receiver, so Windows can't separate them. Use a keyboard with its own cable or receiver.",
                          "To główna klawiatura. Naciśnij spację na drugiej.\n\nJeśli to była druga, obie używają jednego odbiornika i nie da się ich rozdzielić. Użyj klawiatury z własnym kablem lub odbiornikiem.");
            return;
        }
        if (b == null)
        {
            body.Text = T("That keyboard isn't connected by USB. Built-in and Bluetooth keyboards can't play the harp this way. Press Space on a USB keyboard.",
                          "Ta klawiatura nie jest podłączona przez USB. Wbudowane klawiatury i Bluetooth nie zadziałają. Naciśnij spację na klawiaturze USB.");
            return;
        }
        step = 0;
        RawKeyboard.StopListening();
        if (RawKeyboard.HasMouse(b))
            Show(T("Does your mouse share this receiver?", "Czy mysz używa tego samego odbiornika?"),
                 T("If your mouse and this keyboard use the same USB receiver, the mouse will stop too while the harp is connected. If they don't, carry on.",
                   "Jeśli mysz i ta klawiatura używają tego samego odbiornika USB, mysz też przestanie działać, gdy harfa jest połączona. Jeśli nie, kontynuuj."),
                 T("Continue", "Kontynuuj"), (Action)(() => SetUp(b)),
                 T("Choose another keyboard", "Wybierz inną klawiaturę"), (Action)ChooseMain);
        else SetUp(b);
    }

    void SetUp(string device)
    {
        Show(T("Setting up…", "Konfiguruję…"), Usbipd.Installed ? T("Approve the Windows prompt.", "Potwierdź monit systemu Windows.") : T("Downloading usbipd-win.", "Pobieram usbipd-win."));
        Background(() =>
        {
            string msi = "-";
            if (!Usbipd.Installed)
            {
                try { msi = Usbipd.Download(); }
                catch (Exception e) { Later(() => Problem(T("The download failed. Check your internet connection.", "Pobieranie nie powiodło się. Sprawdź połączenie z internetem.") + "\n\n" + e.Message)); return; }
                Later(() => body.Text = T("Approve the Windows prompt. This can take a minute.", "Potwierdź monit systemu Windows. To może potrwać minutę."));
            }
            int result = Usbipd.RunElevated("--setup \"" + device + "\" \"" + msi + "\"");
            Later(() =>
            {
                if (result == Usbipd.Declined) { Problem(T("Windows needs your approval to share the keyboard with the harp. Nothing was changed.", "Windows wymaga zgody, aby udostępnić klawiaturę harfie. Nic nie zmieniono.")); return; }
                if (result != 0 && result != Usbipd.Restart)
                {
                    string log = ""; try { log = File.ReadAllText(Usbipd.LogFile).Trim(); } catch (IOException) { }
                    Problem(T("Setup didn't finish.", "Konfiguracja nie została ukończona.") + (log == "" ? "" : "\n\n" + log)); return;
                }
                harpKeyboard = device;
                try { File.WriteAllText(saved, device); } catch (IOException) { }
                Shortcut();
                if (result == Usbipd.Restart) RestartNeeded(); else Play();
            });
        });
    }

    void RestartNeeded()
    {
        Show(T("Restart Windows once", "Uruchom Windows ponownie"),
             T("The keyboard tool will start working after a restart. Then open Keyboard Harp from your desktop.", "Program zacznie działać po ponownym uruchomieniu. Potem otwórz Harfę z pulpitu (Keyboard Harp)."),
             "OK", (Action)Close);
    }

    void Problem(string text)
    {
        step = 0; RawKeyboard.StopListening();
        Show(T("That didn't work", "To się nie udało"), text, T("Try again", "Spróbuj ponownie"), (Action)Welcome, T("Close", "Zamknij"), (Action)Close);
    }

    void Play()
    {
        link = new Link(harpKeyboard);
        server = new PageServer(link);
        server.Changed += s => Later(() => Status(s));
        string error = server.Start();
        if (error != null) { Problem(error); return; }
        Status("idle");
    }

    void Status(string s)
    {
        if (server == null) return;       // choosing again
        string h, t;
        if (s == "ready")
        {
            h = T("Playing", "Gramy");
            t = T("The second keyboard plays only the harp. Close this window or the harp page and it types normally again.", "Druga klawiatura gra tylko na harfie. Zamknij to okno lub stronę harfy, a znów będzie pisać normalnie.");
        }
        else if (s == "taking")
        {
            h = T("Connecting the keyboard…", "Łączę klawiaturę…"); t = T("This takes a few seconds.", "To potrwa kilka sekund.");
        }
        else if (s == "missing")
        {
            h = T("Keyboard not found", "Nie znaleziono klawiatury");
            t = T("Plug the harp keyboard into the same USB port as before, or choose it again.", "Podłącz klawiaturę harfy do tego samego portu USB co wcześniej albo wybierz ją ponownie.");
        }
        else if (s == "service")
        {
            h = T("Restart Windows once", "Uruchom Windows ponownie"); t = T("The keyboard tool isn't running yet. A restart should start it.", "Program do klawiatur jeszcze nie działa. Ponowne uruchomienie powinno pomóc.");
        }
        else if (s == "refused")
        {
            h = T("Windows is holding on to the keyboard", "Windows nie oddaje klawiatury");
            t = T("Unplug the harp keyboard, plug it back into the same port, and wait a few seconds.", "Odłącz klawiaturę harfy, podłącz ją do tego samego portu i poczekaj kilka sekund.");
        }
        else if (s == "unsupported")
        {
            h = T("This keyboard won't work", "Ta klawiatura nie zadziała"); t = T("It doesn't support the basic USB keyboard mode. Try a different one.", "Nie obsługuje podstawowego trybu klawiatury USB. Wypróbuj inną.");
        }
        else
        {
            h = T("Ready to play", "Gotowe do gry");
            t = T("On the harp page, press Connect second keyboard. If it's already waiting, it connects by itself.\n\nKeep this window open while you play.", "Na stronie harfy naciśnij Połącz drugą klawiaturę. Jeśli strona już czeka, połączy się sama.\n\nNie zamykaj tego okna podczas gry.");
        }
        if (heading.Text == h) return;
        Show(h, t, T("Open the harp", "Otwórz harfę"), (Action)(() => Process.Start(Program.HarpPage)),
            T("Choose another keyboard", "Wybierz inną klawiaturę"), (Action)ChooseMain,
            T("Remove", "Usuń"), (Action)AskRemove);
    }

    void AskRemove()
    {
        if (MessageBox.Show(this, T("Remove the second keyboard setup from this PC? This also uninstalls usbipd-win if Keyboard Harp installed it.",
                "Usunąć konfigurację drugiej klawiatury z tego komputera? Odinstaluje to też usbipd-win, jeśli zainstalowała go Harfa."),
                "Keyboard Harp", MessageBoxButtons.OKCancel) != DialogResult.OK) return;
        if (server != null) { server.Stop(); server = null; }
        if (link != null) { link.Stop(); link = null; }
        Show(T("Removing…", "Usuwam…"), T("Approve the Windows prompt.", "Potwierdź monit systemu Windows."));
        Background(() =>
        {
            Thread.Sleep(3000);    // let Windows take the keyboard back first
            int r = Usbipd.RunElevated("--remove");
            Later(() =>
            {
                if (r != 0) { Problem(T("Removal didn't finish. You can also uninstall usbipd-win in Windows Settings, under Apps.", "Usuwanie nie zostało ukończone. Możesz też odinstalować usbipd-win w Ustawieniach, w sekcji Aplikacje.")); return; }
                try { File.Delete(saved); File.Delete(ShortcutPath); } catch (IOException) { }
                harpKeyboard = null;
                Show(T("Removed", "Usunięto"), T("Both keyboards type normally again.", "Obie klawiatury znów piszą normalnie."), T("Close", "Zamknij"), (Action)Close);
            });
        });
    }

    static string ShortcutPath { get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "Keyboard Harp.lnk"); } }

    static void Shortcut()
    {
        try
        {
            Type t = Type.GetTypeFromProgID("WScript.Shell");
            object shell = Activator.CreateInstance(t);
            object s = t.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[] { ShortcutPath });
            s.GetType().InvokeMember("TargetPath", BindingFlags.SetProperty, null, s, new object[] { Application.ExecutablePath });
            s.GetType().InvokeMember("Save", BindingFlags.InvokeMethod, null, s, null);
        }
        catch (Exception) { }     // a missing shortcut is no reason to stop
    }

    protected override void OnFormClosed(FormClosedEventArgs e)
    {
        if (server != null) server.Stop();
        if (link != null) link.Stop();
        base.OnFormClosed(e);
    }
}

// ---------- which physical keyboard was pressed ----------
static class RawKeyboard
{
    [StructLayout(LayoutKind.Sequential)] struct RawDevice { public ushort Page, Usage; public uint Flags; public IntPtr Target; }
    [StructLayout(LayoutKind.Sequential)] struct RawListItem { public IntPtr Device; public uint Type; }
    [DllImport("user32.dll")] static extern bool RegisterRawInputDevices(RawDevice[] d, uint n, uint size);
    [DllImport("user32.dll")] static extern uint GetRawInputData(IntPtr h, uint cmd, byte[] data, ref uint size, uint header);
    [DllImport("user32.dll")] static extern uint GetRawInputDeviceList([Out] RawListItem[] list, ref uint n, uint size);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern uint GetRawInputDeviceInfoW(IntPtr dev, uint cmd, StringBuilder name, ref uint size);
    [DllImport("cfgmgr32.dll", CharSet = CharSet.Unicode)] static extern int CM_Locate_DevNodeW(out uint node, string id, uint flags);
    [DllImport("cfgmgr32.dll")] static extern int CM_Get_Parent(out uint parent, uint node, uint flags);
    [DllImport("cfgmgr32.dll", CharSet = CharSet.Unicode)] static extern int CM_Get_Device_IDW(uint node, StringBuilder id, int length, uint flags);

    public static bool Listen(IntPtr window) { return Register(0x100, window); }            // RIDEV_INPUTSINK
    public static void StopListening() { try { Register(1, IntPtr.Zero); } catch (EntryPointNotFoundException) { } }
    static bool Register(uint flags, IntPtr window)
    {
        var d = new RawDevice(); d.Page = 1; d.Usage = 6; d.Flags = flags; d.Target = window;
        return RegisterRawInputDevices(new[] { d }, 1, (uint)Marshal.SizeOf(typeof(RawDevice)));
    }

    // The keyboard on which Space just went down or up, or null.
    public static string Space(IntPtr handle, out bool up)
    {
        up = false;
        var b = new byte[128]; uint size = (uint)b.Length;
        uint n = GetRawInputData(handle, 0x10000003, b, ref size, 24);
        if (n == uint.MaxValue || n < 40 || BitConverter.ToUInt32(b, 0) != 1) return null;
        up = (BitConverter.ToUInt16(b, 26) & 1) != 0;
        var device = (IntPtr)BitConverter.ToInt64(b, 8);
        return device != IntPtr.Zero && BitConverter.ToUInt16(b, 30) == 0x20 ? Name(device) : null;
    }

    static string Name(IntPtr device)
    {
        var s = new StringBuilder(512); uint n = (uint)s.Capacity;
        uint r = GetRawInputDeviceInfoW(device, 0x20000007, s, ref n);
        return r == uint.MaxValue || r == 0 ? null : s.ToString();
    }

    // \\?\HID#VID_1234&PID_5678&MI_00#7&abc&0&0000#{guid}  ->  the USB device it hangs from, USB\VID_1234&PID_5678\serial
    public static string UsbDevice(string name)
    {
        string[] parts = (name ?? "").Split('#');
        if (parts.Length < 3) return null;
        string id = Regex.Replace(parts[0], @"^\\\\\?\\", "") + "\\" + parts[1] + "\\" + parts[2];
        uint node;
        if (CM_Locate_DevNodeW(out node, id, 0) != 0) return null;
        for (int i = 0; i < 6; i++)
        {
            var s = new StringBuilder(256);
            if (CM_Get_Device_IDW(node, s, s.Capacity, 0) != 0) return null;
            id = s.ToString().ToUpperInvariant();
            if (IsWholeUsbDevice(id)) return id;
            if (CM_Get_Parent(out node, node, 0) != 0) return null;
        }
        return null;
    }
    public static bool IsWholeUsbDevice(string id) { return Regex.IsMatch(id, @"^USB\\VID_[0-9A-F]{4}&PID_[0-9A-F]{4}\\[^""]+$"); }

    public static bool HasMouse(string usbDevice)
    {
        uint n = 0, size = (uint)Marshal.SizeOf(typeof(RawListItem));
        GetRawInputDeviceList(null, ref n, size);
        var list = new RawListItem[n + 8]; n = (uint)list.Length;
        uint got = GetRawInputDeviceList(list, ref n, size);
        if (got == uint.MaxValue) return false;
        for (int i = 0; i < got; i++)
            if (list[i].Type == 0 && UsbDevice(Name(list[i].Device)) == usbDevice) return true;
        return false;
    }
}

// ---------- installing and asking usbipd-win ----------
static class Usbipd
{
    public const int Declined = -1, Restart = 2;
    const string Url = "https://github.com/dorssel/usbipd-win/releases/download/v5.3.0/usbipd-win_5.3.0_x64.msi";
    const string Hash = "1c984914aec944de19b64eff232421439629699f8138e3ddc29301175bc6d938";
    const string Marker = @"SOFTWARE\KeyboardHarp";        // remembers that this program installed usbipd-win
    public static string Exe = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"usbipd-win\usbipd.exe");
    public static readonly string LogFile = Path.Combine(Program.Folder, "setup.txt");
    public static bool Installed { get { return File.Exists(Exe); } }

    static string Sha256(Stream s) { using (SHA256 h = SHA256.Create()) return BitConverter.ToString(h.ComputeHash(s)).Replace("-", "").ToLowerInvariant(); }

    public static string Download()
    {
        ServicePointManager.SecurityProtocol = (SecurityProtocolType)3072;    // TLS 1.2
        string file = Path.Combine(Program.Folder, "usbipd-win.msi");
        using (var web = new WebClient()) web.DownloadFile(Url, file);
        using (FileStream f = File.OpenRead(file))
            if (Sha256(f) != Hash) throw new InvalidDataException("The downloaded file is not the expected version.");
        return file;
    }

    public static int RunElevated(string arguments)
    {
        try
        {
            try { File.Delete(LogFile); } catch (IOException) { }
            var i = new ProcessStartInfo(Application.ExecutablePath, arguments);
            i.Verb = "runas"; i.UseShellExecute = true;
            using (Process p = Process.Start(i)) { p.WaitForExit(); return p.ExitCode; }
        }
        catch (System.ComponentModel.Win32Exception) { return Declined; }
    }

    // Runs as administrator, after the Windows prompt.
    public static int Setup(string device, string msi)
    {
        try
        {
            if (!RawKeyboard.IsWholeUsbDevice(device)) return Fail("Unexpected device: " + device);
            if (!Installed)
            {
                using (FileStream f = new FileStream(msi, FileMode.Open, FileAccess.Read, FileShare.Read))   // stays locked while installing
                {
                    if (Sha256(f) != Hash) return Fail("The installer changed after the download.");
                    string output; int r = Run(System("msiexec.exe"), "/i \"" + msi + "\" /qn /norestart", out output);
                    if (r != 0 && r != 3010) return Fail("The usbipd-win installer stopped with code " + r + ".");
                }
                using (var k = Microsoft.Win32.Registry.LocalMachine.CreateSubKey(Marker)) k.SetValue("InstalledUsbipd", 1);
                // the harp only needs this computer, so close the opening usbipd makes for the local network
                string o; Run(System("netsh.exe"), "advfirewall firewall set rule name=usbipd new enable=no", out o);
                try { File.Delete(msi); } catch (IOException) { }
            }
            Dictionary<string, object> d = Find(device);
            if (d == null || d["BusId"] == null) return Fail("usbipd-win can't see that keyboard.");
            if (d["PersistedGuid"] == null)
            {
                string output; int r = Run(Exe, "bind --busid " + d["BusId"], out output);
                d = Find(device);
                if (d == null || d["PersistedGuid"] == null) return Fail(output.Trim() == "" ? "usbipd bind stopped with code " + r + "." : output);
            }
            for (int i = 0; i < 20; i++) { if (Running()) return 0; Thread.Sleep(500); }
            return Restart;
        }
        catch (Exception e) { return Fail(e.Message); }
    }

    public static int Remove()
    {
        try
        {
            bool ours = false;
            using (var k = Microsoft.Win32.Registry.LocalMachine.OpenSubKey(Marker)) ours = k != null && k.GetValue("InstalledUsbipd") != null;
            string saved = Path.Combine(Program.Folder, "keyboard.txt"), output;
            if (Installed && File.Exists(saved))
            {
                Dictionary<string, object> d = Find(File.ReadAllText(saved).Trim());
                if (d != null && d["PersistedGuid"] != null) Run(Exe, "unbind --guid " + d["PersistedGuid"], out output);
            }
            if (ours && Installed)
            {
                string code = null;
                using (var u = Microsoft.Win32.Registry.LocalMachine.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"))
                    foreach (string n in u.GetSubKeyNames())
                        using (var k = u.OpenSubKey(n))
                            if (Regex.IsMatch(n, @"^\{[0-9A-Fa-f-]+\}$") && (k.GetValue("DisplayName") as string ?? "").StartsWith("usbipd-win")) code = n;
                if (code == null) return Fail("usbipd-win is not in the list of installed apps.");
                int r = Run(System("msiexec.exe"), "/x " + code + " /qn /norestart", out output);
                if (r != 0 && r != 3010) return Fail("The usbipd-win uninstaller stopped with code " + r + ".");
            }
            Microsoft.Win32.Registry.LocalMachine.DeleteSubKeyTree(Marker, false);
            return 0;
        }
        catch (Exception e) { return Fail(e.Message); }
    }

    static int Fail(string why) { try { File.WriteAllText(LogFile, why); } catch (Exception) { } return 1; }
    static string System(string exe) { return Path.Combine(Environment.SystemDirectory, exe); }

    static bool Running()
    {
        try { using (var c = new TcpClient()) { c.Connect(IPAddress.Loopback, 3240); return true; } }
        catch (SocketException) { return false; }
    }

    static int Run(string exe, string arguments, out string output)
    {
        var i = new ProcessStartInfo(exe, arguments);
        i.UseShellExecute = false; i.CreateNoWindow = true; i.RedirectStandardOutput = true; i.RedirectStandardError = true;
        i.StandardOutputEncoding = Encoding.UTF8;
        using (Process p = Process.Start(i))
        {
            var errors = new StringBuilder();
            p.ErrorDataReceived += (s, e) => { if (e.Data != null) lock (errors) errors.AppendLine(e.Data); };
            p.BeginErrorReadLine();
            output = p.StandardOutput.ReadToEnd();
            p.WaitForExit();
            lock (errors) errorText = errors.ToString();
            if (output.Trim() == "") output = errorText;
            return p.ExitCode;
        }
    }
    static string errorText = "";

    // usbipd-win's record of one USB device: BusId is null when it's unplugged, PersistedGuid when it isn't shared yet.
    public static Dictionary<string, object> Find(string device)
    {
        string json; Run(Exe, "state", out json);
        int start = json.IndexOf('{');
        if (start < 0) return null;
        var state = new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(json.Substring(start));
        foreach (object o in (System.Collections.IEnumerable)state["Devices"])
        {
            var d = (Dictionary<string, object>)o;
            if (!string.Equals(d["InstanceId"] as string, device, StringComparison.OrdinalIgnoreCase)) continue;
            foreach (string k in new[] { "BusId", "PersistedGuid" }) if (!d.ContainsKey(k)) d[k] = null;
            return d;
        }
        return null;
    }
}

// ---------- holding the keyboard: a USB/IP client for a boot-protocol keyboard ----------
class Link
{
    readonly string device;
    readonly object gate = new object();
    TcpClient tcp;
    bool wanted, running, stopped;
    uint seq;
    public Action<string> Send = delegate { };      // "down KeyQ", "up KeyQ"
    public Action<string> State = delegate { };     // taking, ready, missing, service, refused, unsupported, idle

    public Link(string device) { this.device = device; }

    public void Want(bool on)
    {
        lock (gate)
        {
            wanted = on && !stopped;
            if (!wanted) { if (tcp != null) tcp.Close(); Monitor.PulseAll(gate); return; }
            if (running) { Monitor.PulseAll(gate); return; }
            running = true;
        }
        var t = new Thread(Loop); t.IsBackground = true; t.Start();
    }
    public void Stop() { stopped = true; Want(false); }

    void Loop()
    {
        while (true)
        {
            string problem;
            State("taking");
            try { problem = Hold(); }
            catch (IOException) { problem = "missing"; }
            catch (SocketException) { problem = "service"; }
            catch (ObjectDisposedException) { problem = "missing"; }
            catch (Exception) { problem = "refused"; }
            lock (gate)
            {
                tcp = null;
                if (wanted) { State(problem); Monitor.Wait(gate, 3000); }     // then try again, for example after a replug
                if (!wanted) { running = false; State("idle"); return; }
            }
        }
    }

    string Hold()
    {
        Dictionary<string, object> d = Usbipd.Find(device);
        if (d == null || d["BusId"] == null || d["PersistedGuid"] == null) return "missing";
        var c = new TcpClient();
        lock (gate) { if (!wanted) return "idle"; tcp = c; }
        var down = new HashSet<string>();
        try
        {
            c.Connect(IPAddress.Loopback, 3240);
            c.NoDelay = true;
            c.ReceiveTimeout = 25000;
            NetworkStream s = c.GetStream();
            var import = new byte[40];
            import[0] = 1; import[1] = 0x11; import[2] = 0x80; import[3] = 3;            // version 1.1.1, OP_REQ_IMPORT
            Encoding.ASCII.GetBytes((string)d["BusId"]).CopyTo(import, 8);
            s.Write(import, 0, import.Length);
            byte[] head = Read(s, 8);
            if (Int(head, 4) != 0) return "refused";
            Read(s, 312);                                                                // device description
            seq = 0;

            byte[] cfg = Control(s, 0x80, 6, 0x0200, 0, 9);
            if (cfg == null || cfg.Length < 9) return "refused";
            cfg = Control(s, 0x80, 6, 0x0200, 0, cfg[2] | cfg[3] << 8);
            if (cfg == null) return "refused";
            int iface, endpoint, packet;
            if (!FindKeyboard(cfg, out iface, out endpoint, out packet)) return "unsupported";
            Control(s, 0x00, 9, cfg[5], 0, 0);                                           // use this configuration
            Control(s, 0x21, 11, 0, iface, 0);                                           // simple "boot" reports
            Control(s, 0x21, 10, 0, iface, 0);                                           // report only changes

            c.ReceiveTimeout = 0;
            Submit(s, endpoint, packet); Submit(s, endpoint, packet);                    // two, so no key falls in a gap
            State("ready");
            while (true)
            {
                byte[] report; int status = Reply(s, true, out report);
                if (status != 0) return "missing";
                Submit(s, endpoint, packet);
                if (report.Length >= 8) Report(report, down);
            }
        }
        finally
        {
            foreach (string k in down) Send("up " + k);
            c.Close();
        }
    }

    public static bool FindKeyboard(byte[] cfg, out int iface, out int endpoint, out int packet)
    {
        iface = endpoint = packet = 0;
        bool keyboard = false;
        for (int i = 0; i + 1 < cfg.Length && cfg[i] >= 2 && i + cfg[i] <= cfg.Length; i += cfg[i])
        {
            if (cfg[i + 1] == 4 && cfg[i] >= 9)      // interface: HID, boot, keyboard
            {
                keyboard = cfg[i + 3] == 0 && cfg[i + 5] == 3 && cfg[i + 6] == 1 && cfg[i + 7] == 1;
                iface = cfg[i + 2];
            }
            else if (cfg[i + 1] == 5 && cfg[i] >= 7 && keyboard && (cfg[i + 2] & 0x80) != 0 && (cfg[i + 3] & 3) == 3)
            {
                endpoint = cfg[i + 2] & 15; packet = (cfg[i + 4] | cfg[i + 5] << 8) & 0x7FF;
                return true;
            }
        }
        return false;
    }

    void Report(byte[] r, HashSet<string> down)
    {
        if (r[2] == 1) return;                       // too many keys at once: keep the last good state
        var now = new HashSet<string>();
        for (int i = 2; i < 8; i++) { string k; if (Keys.TryGetValue(r[i], out k)) now.Add(k); }
        for (int i = 0; i < 8; i++) if ((r[0] & 1 << i) != 0) now.Add(Keys[224 + i]);
        foreach (string k in new List<string>(down)) if (!now.Contains(k)) { down.Remove(k); Send("up " + k); }
        foreach (string k in now) if (down.Add(k)) Send("down " + k);
    }

    // --- USB/IP messages: 48-byte big-endian headers ---
    static void Put(byte[] b, int at, uint v) { b[at] = (byte)(v >> 24); b[at + 1] = (byte)(v >> 16); b[at + 2] = (byte)(v >> 8); b[at + 3] = (byte)v; }
    static int Int(byte[] b, int at) { return b[at] << 24 | b[at + 1] << 16 | b[at + 2] << 8 | b[at + 3]; }

    void Command(NetworkStream s, bool input, int endpoint, int length, byte[] setup)
    {
        var h = new byte[48];
        Put(h, 0, 1); Put(h, 4, ++seq); Put(h, 12, input ? 1u : 0u); Put(h, 16, (uint)endpoint); Put(h, 24, (uint)length);
        if (setup != null) setup.CopyTo(h, 40);
        s.Write(h, 0, h.Length);
    }
    void Submit(NetworkStream s, int endpoint, int length) { Command(s, true, endpoint, length, null); }

    static int Reply(NetworkStream s, bool input, out byte[] data)
    {
        byte[] h = Read(s, 48);
        int status = Int(h, 20), length = Int(h, 24);
        if (Int(h, 0) != 3 || length < 0 || length > 65535) throw new IOException("Unexpected reply.");
        data = input ? Read(s, length) : new byte[0];
        return status;
    }

    byte[] Control(NetworkStream s, int type, int request, int value, int index, int length)
    {
        Command(s, (type & 0x80) != 0, 0, length, new[] { (byte)type, (byte)request, (byte)value, (byte)(value >> 8), (byte)index, (byte)(index >> 8), (byte)length, (byte)(length >> 8) });
        byte[] data; int status = Reply(s, (type & 0x80) != 0, out data);
        return status == 0 ? data : null;
    }

    static byte[] Read(Stream s, int n)
    {
        var b = new byte[n];
        for (int got = 0; got < n; ) { int r = s.Read(b, got, n - got); if (r <= 0) throw new IOException("Closed."); got += r; }
        return b;
    }

    // USB key numbers, named as browsers name key positions (KeyboardEvent.code)
    static readonly Dictionary<int, string> Keys = new Dictionary<int, string>();
    static Link()
    {
        for (int i = 0; i < 26; i++) Keys[4 + i] = "Key" + (char)('A' + i);
        for (int i = 1; i <= 9; i++) { Keys[29 + i] = "Digit" + i; Keys[88 + i] = "Numpad" + i; }
        Keys[39] = "Digit0"; Keys[98] = "Numpad0"; Keys[42] = "Backspace"; Keys[44] = "Space"; Keys[45] = "Minus"; Keys[46] = "Equal";
        Keys[47] = "BracketLeft"; Keys[48] = "BracketRight"; Keys[51] = "Semicolon"; Keys[52] = "Quote"; Keys[54] = "Comma"; Keys[55] = "Period"; Keys[56] = "Slash";
        Keys[79] = "ArrowRight"; Keys[80] = "ArrowLeft"; Keys[81] = "ArrowDown"; Keys[82] = "ArrowUp";
        for (int i = 1; i <= 12; i++) Keys[57 + i] = "F" + i;
        Keys[40] = "Enter"; Keys[43] = "Tab"; Keys[49] = Keys[50] = "Backslash"; Keys[53] = "Backquote"; Keys[57] = "CapsLock"; Keys[101] = "ContextMenu";
        string[] mods = { "Control", "Shift", "Alt", "Meta" };                       // sent as bits, numbered here as USB does
        for (int i = 0; i < 8; i++) Keys[224 + i] = mods[i % 4] + (i < 4 ? "Left" : "Right");
        Keys[84] = "NumpadDivide"; Keys[85] = "NumpadMultiply"; Keys[86] = "NumpadSubtract"; Keys[87] = "NumpadAdd";
    }
}

// ---------- talking to the harp page: a small WebSocket server on 127.0.0.1, for the harp's site only ----------
class PageServer
{
    const int Port = 47821;
    readonly Link link;
    readonly List<TcpClient> pages = new List<TcpClient>();
    readonly object coming = new object();       // one page joins or leaves at a time
    TcpListener listener;
    volatile bool stopped;
    string state = "idle";
    public event Action<string> Changed = delegate { };

    public PageServer(Link link)
    {
        this.link = link;
        link.Send = Send;
        link.State = s => { state = s; Send("state " + s); Changed(s); };
    }

    public string Start()
    {
        listener = new TcpListener(IPAddress.Loopback, Port);
        try { listener.Start(); }
        catch (SocketException) { return Program.T("Another program is using the harp's connection. Wait a minute, then try again.", "Inny program używa połączenia harfy. Poczekaj minutę i spróbuj ponownie."); }
        var t = new Thread(() =>
        {
            while (!stopped)
            {
                TcpClient c;
                try { c = listener.AcceptTcpClient(); } catch (Exception) { return; }
                var w = new Thread(() => Serve(c)); w.IsBackground = true; w.Start();
            }
        });
        t.IsBackground = true; t.Start();
        return null;
    }

    public void Stop()
    {
        stopped = true;
        listener.Stop();
        lock (pages) foreach (TcpClient c in pages) c.Close();
    }

    static bool Allowed(string origin)
    {
        return origin == "https://badrian404.github.io" || Regex.IsMatch(origin, @"^http://(localhost|127\.0\.0\.1)(:\d+)?$");
    }

    void Serve(TcpClient c)
    {
        bool joined = false;
        try
        {
            c.NoDelay = true; c.SendTimeout = 500; c.ReceiveTimeout = 5000;
            NetworkStream net = c.GetStream();
            var head = new StringBuilder();
            while (!head.ToString().EndsWith("\r\n\r\n"))
            {
                int b = net.ReadByte();
                if (b < 0 || head.Length > 16384) return;
                head.Append((char)b);
            }
            string key = Header(head.ToString(), "Sec-WebSocket-Key");
            if (key == "" || !Allowed(Header(head.ToString(), "Origin")))
            {
                Write(net, "HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
                return;
            }
            string accept;
            using (SHA1 sha = SHA1.Create()) accept = Convert.ToBase64String(sha.ComputeHash(Encoding.ASCII.GetBytes(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11")));
            Write(net, "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + accept + "\r\n\r\n");
            c.ReceiveTimeout = 0;
            lock (coming)
            {
                lock (pages) { pages.Add(c); Frame(c, "version 2"); Frame(c, "state " + (state == "idle" ? "taking" : state)); }
                joined = true;
                link.Want(true);
            }
            net.ReadByte();      // the page only ever sends a goodbye
        }
        catch (IOException) { }
        catch (ObjectDisposedException) { }
        catch (InvalidOperationException) { }
        finally
        {
            c.Close();
            if (joined)
            {
                lock (pages) pages.Remove(c);
                if (!stopped) Thread.Sleep(1500);         // reloading the page shouldn't hand the keyboard back and forth
                lock (coming)
                {
                    bool last; lock (pages) last = pages.Count == 0;
                    if (last) link.Want(false);
                }
            }
        }
    }

    static string Header(string head, string name)
    {
        Match m = Regex.Match(head, "^" + name + ":[ \t]*(.*?)[ \t]*\r$", RegexOptions.IgnoreCase | RegexOptions.Multiline);
        return m.Success ? m.Groups[1].Value : "";
    }
    static void Write(Stream s, string t) { byte[] b = Encoding.ASCII.GetBytes(t); s.Write(b, 0, b.Length); }

    static void Frame(TcpClient c, string text)     // always under 126 bytes
    {
        byte[] t = Encoding.ASCII.GetBytes(text), f = new byte[t.Length + 2];
        f[0] = 0x81; f[1] = (byte)t.Length; t.CopyTo(f, 2);
        try { c.GetStream().Write(f, 0, f.Length); } catch (Exception) { c.Close(); }
    }
    void Send(string text) { lock (pages) foreach (TcpClient c in pages) Frame(c, text); }
}
