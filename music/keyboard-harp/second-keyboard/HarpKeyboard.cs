// Keyboard Harp: second keyboard helper for Windows.
//
// Captures ONE chosen keyboard through the Interception driver and passes its keys to the
// Keyboard Harp page over a WebSocket that only this computer can reach. Every other keyboard
// is left alone. While no harp page is connected, the chosen keyboard types as usual.
// Closing this window releases it. Nothing is recorded or sent over the network.
//
// start.cmd compiles this file with the C# compiler that ships with Windows (C# 5).
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

static class HarpKeyboard
{
    const int Port = 47821;
    const int Keyboards = 10;                 // Interception numbers keyboards 1 to 10
    const ushort Up = 1, E0 = 2, E1 = 4, All = 0xFFFF;

    [StructLayout(LayoutKind.Explicit, Size = 20)]
    struct Stroke
    {
        [FieldOffset(0)] public ushort Code;
        [FieldOffset(2)] public ushort State;
        [FieldOffset(4)] public uint Information;
    }

    [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
    delegate int Predicate(int device);

    const string Dll = "interception.dll";
    const CallingConvention C = CallingConvention.Cdecl;
    [DllImport(Dll, CallingConvention = C)] static extern IntPtr interception_create_context();
    [DllImport(Dll, CallingConvention = C)] static extern void interception_destroy_context(IntPtr ctx);
    [DllImport(Dll, CallingConvention = C)] static extern void interception_set_filter(IntPtr ctx, Predicate p, ushort filter);
    [DllImport(Dll, CallingConvention = C)] static extern int interception_wait_with_timeout(IntPtr ctx, uint ms);
    [DllImport(Dll, CallingConvention = C)] static extern int interception_send(IntPtr ctx, int device, ref Stroke s, uint n);
    [DllImport(Dll, CallingConvention = C)] static extern int interception_receive(IntPtr ctx, int device, ref Stroke s, uint n);
    [DllImport(Dll, CallingConvention = C)] static extern uint interception_get_hardware_id(IntPtr ctx, int device, byte[] buffer, uint size);

    static IntPtr ctx;
    static readonly HashSet<int> captured = new HashSet<int>();
    static readonly Predicate Everything = d => d >= 1 && d <= Keyboards ? 1 : 0;   // kept in fields so they are not collected
    static readonly Predicate Chosen = d => captured.Contains(d) ? 1 : 0;

    static readonly bool Polish = CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "pl";
    static void Say(string en, string pl) { Console.WriteLine(Polish ? pl : en); }

    static int Main()
    {
        try { Console.OutputEncoding = new UTF8Encoding(false); } catch (Exception) { }
        Console.WriteLine("Keyboard Harp");
        Console.WriteLine();
        try { ctx = interception_create_context(); }
        catch (DllNotFoundException)
        {
            Say("interception.dll is missing. Copy it from library\\x64 in the Interception download into this folder.",
                "Brakuje pliku interception.dll. Skopiuj go do tego folderu z library\\x64 w pobranym pakiecie Interception.");
            return 1;
        }
        catch (BadImageFormatException)
        {
            Say("This is the wrong interception.dll. Use the one from library\\x64.",
                "To niewłaściwy plik interception.dll. Użyj tego z folderu library\\x64.");
            return 1;
        }
        if (ctx == IntPtr.Zero)
        {
            Say("The Interception driver isn't running. Install it as administrator, then restart Windows.",
                "Sterownik Interception nie działa. Zainstaluj go jako administrator i uruchom Windows ponownie.");
            return 1;
        }
        try { return Run(); }
        finally { interception_destroy_context(ctx); }
    }

    static int Run()
    {
        for (int tries = 0; ; tries++)
        {
            try { Server.Start(Port); break; }
            catch (SocketException)
            {
                // after a quick restart the old connection can hold the port for a minute or so
                if (tries == 130 || Server.Answers(Port))
                {
                    Say("This helper is already running in another window.", "Ten program działa już w innym oknie.");
                    return 1;
                }
                if (tries == 0) Say("Waiting for the last connection to close. This can take a minute.",
                                    "Czekam na zamknięcie poprzedniego połączenia. Może to potrwać minutę.");
                Thread.Sleep(1000);
            }
        }

        string file = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "keyboard.txt");
        string group = null;       // saved keyboard: every interface that shares its maker and model
        int single = 0;            // two identical keyboards: this device only, not saved
        string singleId = null;
        try { if (File.Exists(file)) group = File.ReadAllText(file).Trim(); } catch (IOException) { }
        if (string.IsNullOrEmpty(group)) Choose(file, out group, out single, out singleId);
        Ready();

        var typed = new HashSet<int>();      // keys Windows saw go down, so it must also see them come up
        var playing = new HashSet<string>(); // keys the harp saw go down
        bool found = true;
        var nextScan = DateTime.MinValue;
        while (true)
        {
            if (DateTime.UtcNow >= nextScan)
            {
                // numbers change when a keyboard is unplugged or the PC wakes, so look it up again
                var now = new HashSet<int>();
                for (int d = 1; d <= Keyboards; d++)
                {
                    string id = HardwareId(d);
                    if (id != "" && (group != null ? Group(id) == group : d == single && id == singleId)) now.Add(d);
                }
                if (!now.SetEquals(captured))
                {
                    interception_set_filter(ctx, Everything, 0);
                    captured.Clear();
                    captured.UnionWith(now);
                    interception_set_filter(ctx, Chosen, All);
                }
                if (found != now.Count > 0)
                {
                    found = now.Count > 0;
                    if (found) Say("Second keyboard found.", "Znaleziono drugą klawiaturę.");
                    else
                    {
                        foreach (string k in playing) Server.Send("up " + k);
                        playing.Clear(); typed.Clear();
                        Say("Second keyboard not found. Plug it in, or press C to choose another.",
                            "Nie znaleziono drugiej klawiatury. Podłącz ją albo naciśnij C, aby wybrać inną.");
                    }
                }
                nextScan = DateTime.UtcNow.AddSeconds(2);
            }
            if (AskedToChoose())
            {
                foreach (string k in playing) Server.Send("up " + k);
                playing.Clear(); typed.Clear(); captured.Clear();
                Choose(file, out group, out single, out singleId);
                Ready();
                nextScan = DateTime.MinValue;
                continue;
            }

            int device = interception_wait_with_timeout(ctx, 200);
            var s = new Stroke();
            if (device < 1 || device > Keyboards || interception_receive(ctx, device, ref s, 1) <= 0) continue;
            bool up = (s.State & Up) != 0;
            int raw = s.Code | (s.State & (E0 | E1)) << 16;

            if (up ? typed.Remove(raw) : Server.Clients == 0 || typed.Contains(raw))
            {
                if (!up) typed.Add(raw);
                interception_send(ctx, device, ref s, 1);
                continue;
            }
            string key = KeyName(s.Code, s.State);
            if (key == null) continue;
            if (up) { if (playing.Remove(key)) Server.Send("up " + key); }
            else if (playing.Add(key)) Server.Send("down " + key);     // false for auto-repeat
        }
    }

    static void Ready()
    {
        Say("Ready. Open Keyboard Harp in Chrome or Edge and press \"Connect second keyboard\".",
            "Gotowe. Otwórz Harfę klawiaturową w Chrome lub Edge i naciśnij „Połącz drugą klawiaturę”.");
        Say("Leave this window open while you play. Close it to get the keyboard back.",
            "Nie zamykaj tego okna podczas gry. Zamknięcie go zwalnia klawiaturę.");
        Say("Press C in this window to choose another keyboard.",
            "Naciśnij C w tym oknie, aby wybrać inną klawiaturę.");
        Console.WriteLine();
    }

    static bool AskedToChoose()
    {
        try { while (Console.KeyAvailable) if (Console.ReadKey(true).Key == ConsoleKey.C) return true; }
        catch (InvalidOperationException) { }  // no console
        return false;
    }

    // Asking for the main keyboard first means it can't be captured by mistake.
    static void Choose(string file, out string group, out int single, out string singleId)
    {
        interception_set_filter(ctx, Everything, All);
        Say("1. Press Space on your MAIN keyboard.", "1. Naciśnij spację na GŁÓWNEJ klawiaturze.");
        int main = NextKeyboard();
        Say("2. Press Space on the keyboard for the HARP.", "2. Naciśnij spację na klawiaturze dla HARFY.");
        int harp;
        while ((harp = NextKeyboard()) == main)
            Say("That was the main keyboard. If it was the other one, both share a wireless receiver and can't be told apart.",
                "To była główna klawiatura. Jeśli nie, obie używają jednego odbiornika i nie da się ich rozróżnić.");
        interception_set_filter(ctx, Everything, 0);

        string id = HardwareId(harp);
        if (id != "" && Group(id) != Group(HardwareId(main)))
        {
            group = Group(id); single = 0; singleId = null;
            try { File.WriteAllText(file, group); } catch (Exception) { }
        }
        else
        {
            group = null; single = harp; singleId = id;
            try { File.Delete(file); } catch (Exception) { }
            Say("Both keyboards are the same model, so you'll be asked again next time.",
                "Obie klawiatury to ten sam model, więc następnym razem pojawi się to samo pytanie.");
        }
        Console.WriteLine();
        try { while (Console.KeyAvailable) Console.ReadKey(true); } catch (InvalidOperationException) { }
    }

    // Waits for a full press and release, passing every key on so nothing gets stuck or lost.
    static int NextKeyboard()
    {
        int pressed = 0, code = 0;
        while (true)
        {
            int device = interception_wait_with_timeout(ctx, 200);
            var s = new Stroke();
            if (device < 1 || device > Keyboards || interception_receive(ctx, device, ref s, 1) <= 0) continue;
            interception_send(ctx, device, ref s, 1);
            if ((s.State & Up) == 0) { if (pressed == 0) { pressed = device; code = s.Code; } }
            else if (device == pressed && s.Code == code) return device;
        }
    }

    static string HardwareId(int device)
    {
        var b = new byte[1024];
        int n = (int)Math.Min(interception_get_hardware_id(ctx, device, b, (uint)b.Length), (uint)b.Length);
        string s = Encoding.Unicode.GetString(b, 0, n & ~1);
        int end = s.IndexOf('\0');
        return end >= 0 ? s.Substring(0, end) : s;
    }

    // One keyboard often appears as several devices. Maker and model number tie them together.
    static string Group(string id)
    {
        var m = Regex.Match(id, "VID[_&]([0-9A-F]+).*?PID[_&]([0-9A-F]+)", RegexOptions.IgnoreCase);
        return (m.Success ? "VID_" + m.Groups[1].Value + "&PID_" + m.Groups[2].Value : id).ToUpperInvariant();
    }

    // Key positions, named as browsers name them (KeyboardEvent.code), whatever the Windows layout.
    static readonly Dictionary<int, string> Names = new Dictionary<int, string>();
    static HarpKeyboard()
    {
        Row(0x02, "Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9 Digit0 Minus Equal Backspace");
        Row(0x10, "KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI KeyO KeyP BracketLeft BracketRight");
        Row(0x1E, "KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon Quote");
        Row(0x2C, "KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma Period Slash");
        Row(0x37, "NumpadMultiply"); Row(0x39, "Space");
        Row(0x47, "Numpad7 Numpad8 Numpad9 NumpadSubtract Numpad4 Numpad5 Numpad6 NumpadAdd Numpad1 Numpad2 Numpad3 Numpad0");
        Row(0x135, "NumpadDivide");
        Row(0x148, "ArrowUp"); Row(0x14B, "ArrowLeft"); Row(0x14D, "ArrowRight"); Row(0x150, "ArrowDown");
    }
    static void Row(int first, string names) { foreach (string n in names.Split(' ')) Names[first++] = n; }
    static string KeyName(int code, int state)
    {
        string n;
        if ((state & E1) != 0) return null;
        return Names.TryGetValue(code + ((state & E0) != 0 ? 0x100 : 0), out n) ? n : null;
    }

    // A small send-only WebSocket server. It listens on 127.0.0.1 only and accepts only the harp's own site.
    static class Server
    {
        static readonly List<TcpClient> clients = new List<TcpClient>();
        static volatile int count;
        public static int Clients { get { return count; } }

        public static void Start(int port)
        {
            var listener = new TcpListener(IPAddress.Loopback, port);
            listener.Start();
            var t = new Thread(() =>
            {
                while (true)
                {
                    TcpClient c = listener.AcceptTcpClient();
                    var w = new Thread(() => Serve(c));
                    w.IsBackground = true;
                    w.Start();
                }
            });
            t.IsBackground = true;
            t.Start();
        }

        public static bool Answers(int port)
        {
            try { using (var c = new TcpClient()) { c.Connect(IPAddress.Loopback, port); return true; } }
            catch (SocketException) { return false; }
        }

        static bool Allowed(string origin)
        {
            return origin == "https://badrian404.github.io"
                || Regex.IsMatch(origin, @"^http://(localhost|127\.0\.0\.1)(:\d+)?$");
        }

        static void Serve(TcpClient c)
        {
            bool joined = false;
            try
            {
                c.NoDelay = true;
                c.SendTimeout = 500;
                c.ReceiveTimeout = 5000;
                NetworkStream net = c.GetStream();
                var head = new StringBuilder();
                while (!head.ToString().EndsWith("\r\n\r\n"))
                {
                    int b = net.ReadByte();
                    if (b < 0 || head.Length > 16384) return;
                    head.Append((char)b);
                }
                string h = head.ToString(), key = Header(h, "Sec-WebSocket-Key");
                if (key == "" || !Allowed(Header(h, "Origin")))
                {
                    Write(net, Encoding.ASCII.GetBytes("HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"));
                    return;
                }
                string accept;
                using (SHA1 sha = SHA1.Create())
                    accept = Convert.ToBase64String(sha.ComputeHash(Encoding.ASCII.GetBytes(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11")));
                Write(net, Encoding.ASCII.GetBytes("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + accept + "\r\n\r\n"));
                c.ReceiveTimeout = 0;
                lock (clients) { clients.Add(c); count = clients.Count; }
                joined = true;
                Say("Harp connected. The second keyboard now plays only the harp.", "Harfa połączona. Druga klawiatura gra teraz tylko na harfie.");
                // the page sends nothing except a close frame, so any data or end of stream means goodbye
                net.ReadByte();
            }
            catch (IOException) { }
            catch (ObjectDisposedException) { }
            catch (InvalidOperationException) { }
            finally
            {
                if (joined)
                {
                    lock (clients) { clients.Remove(c); count = clients.Count; }
                    if (count == 0) Say("Harp disconnected. The second keyboard types as usual.", "Harfa rozłączona. Druga klawiatura pisze normalnie.");
                }
                c.Close();
            }
        }

        static string Header(string head, string name)
        {
            Match m = Regex.Match(head, "^" + name + ":[ \t]*(.*?)[ \t]*\r$", RegexOptions.IgnoreCase | RegexOptions.Multiline);
            return m.Success ? m.Groups[1].Value : "";
        }

        static void Write(Stream s, byte[] b) { s.Write(b, 0, b.Length); }

        public static void Send(string text)   // always under 126 bytes, so the short frame form is enough
        {
            byte[] t = Encoding.ASCII.GetBytes(text), f = new byte[t.Length + 2];
            f[0] = 0x81; f[1] = (byte)t.Length;
            t.CopyTo(f, 2);
            TcpClient[] now;
            lock (clients) now = clients.ToArray();
            foreach (TcpClient c in now)
                try { Write(c.GetStream(), f); }
                catch (Exception) { c.Close(); }   // its reader thread then removes it
        }
    }
}
