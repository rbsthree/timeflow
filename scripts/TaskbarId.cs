// Windows groups a window with a pinned shortcut only when both carry the same
// AppUserModelID. The browser assigns its own ID to app windows, so read it from the
// live TimeFlow window and store it on the shortcut. (C# 5: Windows PowerShell 5.1.)
using System;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
using System.Text;

public static class TaskbarId
{
    [StructLayout(LayoutKind.Sequential, Pack = 4)]
    struct PropertyKey { public Guid Format; public uint Id; }

    [StructLayout(LayoutKind.Sequential)]
    struct PropVariant { public ushort Type; ushort r1, r2, r3; public IntPtr Value; IntPtr extra; }

    [ComImport, Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IPropertyStore
    {
        void GetCount(out uint count);
        void GetAt(uint index, out PropertyKey key);
        void GetValue(ref PropertyKey key, out PropVariant value);
        void SetValue(ref PropertyKey key, ref PropVariant value);
        void Commit();
    }

    [ComImport, Guid("00021401-0000-0000-C000-000000000046")]
    class ShellLink { }

    delegate bool EnumWindowsProc(IntPtr window, IntPtr param);

    [DllImport("user32.dll")] static extern bool EnumWindows(EnumWindowsProc callback, IntPtr param);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr window, StringBuilder text, int max);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr window, StringBuilder text, int max);
    [DllImport("shell32.dll", PreserveSig = false)] static extern void SHGetPropertyStoreForWindow(IntPtr window, ref Guid iid, out IPropertyStore store);
    [DllImport("ole32.dll")] static extern int PropVariantClear(ref PropVariant value);

    const ushort VT_LPWSTR = 31;

    static PropertyKey IdKey()
    {
        PropertyKey key = new PropertyKey();
        key.Format = new Guid("9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3");
        key.Id = 5;
        return key;
    }

    // Returns the ID of the open TimeFlow app window, or null when there is none.
    public static string FromWindow(string title)
    {
        string result = null;
        EnumWindows(delegate(IntPtr window, IntPtr param)
        {
            if (!IsWindowVisible(window)) return true;
            StringBuilder text = new StringBuilder(256);
            GetWindowText(window, text, text.Capacity);
            if (text.ToString() != title) return true;
            // Browser windows only: a File Explorer window may have the same title.
            text = new StringBuilder(256);
            GetClassName(window, text, text.Capacity);
            if (!text.ToString().StartsWith("Chrome_WidgetWin_", StringComparison.Ordinal)) return true;
            try { result = ReadId(window); } catch (Exception) { }
            return string.IsNullOrEmpty(result);
        }, IntPtr.Zero);
        return string.IsNullOrEmpty(result) ? null : result;
    }

    static string ReadId(IntPtr window)
    {
        Guid iid = typeof(IPropertyStore).GUID;
        IPropertyStore store;
        SHGetPropertyStoreForWindow(window, ref iid, out store);
        PropertyKey key = IdKey();
        PropVariant value;
        store.GetValue(ref key, out value);
        try { return value.Type == VT_LPWSTR ? Marshal.PtrToStringUni(value.Value) : null; }
        finally { PropVariantClear(ref value); }
    }

    public static void SetOnShortcut(string path, string id)
    {
        object link = new ShellLink();
        IPersistFile file = (IPersistFile)link;
        file.Load(path, 2); // STGM_READWRITE
        IPropertyStore store = (IPropertyStore)link;
        PropertyKey key = IdKey();
        PropVariant value = new PropVariant();
        value.Type = VT_LPWSTR;
        value.Value = Marshal.StringToCoTaskMemUni(id);
        try { store.SetValue(ref key, ref value); store.Commit(); }
        finally { PropVariantClear(ref value); }
        file.Save(path, true);
    }
}
