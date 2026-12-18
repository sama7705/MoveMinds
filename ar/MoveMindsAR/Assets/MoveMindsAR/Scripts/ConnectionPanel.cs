using System;
using UnityEngine;

/// <summary>Small settings window for the grown-up: the address of Laptop 1 and the student's UserID.
/// Saved on this computer. Everything is optional: without it the game runs offline.</summary>
public class ConnectionPanel : MonoBehaviour
{
    public const int DefaultPort = 8010; // the read-only AR link, see backend/app/ar_link.py
    const string ServerKey = "moveminds.server", StudentKey = "moveminds.student";

    public ShapeQuestAR game;
    string server = "", student = "", message = "";
    bool open;

    /// <summary>True while the pointer is over the panel, so a click there is not a tap on a shape.</summary>
    public static bool PointerOverPanel { get; private set; }

    void Start()
    {
        server = PlayerPrefs.GetString(ServerKey, "");
        student = PlayerPrefs.GetString(StudentKey, "");
        if (server != "" && student != "") Connect(false);
    }

    /// <summary>"192.168.1.20" becomes "http://192.168.1.20:8010". Empty result = not usable; error says why.</summary>
    public static string CleanAddress(string typed, out string error)
    {
        error = "";
        string s = (typed ?? "").Trim().TrimEnd('/');
        if (s == "") { error = "Type the address shown on Laptop 1."; return ""; }
        if (!s.Contains("://")) s = "http://" + s;
        Uri uri;
        if (!Uri.TryCreate(s, UriKind.Absolute, out uri) || uri.Scheme != "http" || uri.Host == "")
        {
            error = "Use an address like 192.168.1.20";
            return "";
        }
        if (uri.IsLoopback)
        {
            error = "localhost is this computer. Use the Wi-Fi address of Laptop 1.";
            return "";
        }
        int port = uri.IsDefaultPort ? DefaultPort : uri.Port;
        return "http://" + uri.Host + ":" + port;
    }

    void Connect(bool save)
    {
        string error;
        string address = CleanAddress(server, out error);
        if (address == "") { message = error; return; }
        student = student.Trim().ToUpperInvariant();
        if (student == "") { message = "Type the student's UserID, e.g. MM-STDA."; return; }
        server = address;
        if (save)
        {
            PlayerPrefs.SetString(ServerKey, server);
            PlayerPrefs.SetString(StudentKey, student);
            PlayerPrefs.Save();
        }
        message = "Connecting...";
        game.Connect(server, student, result => message = result);
    }

    void PlayOffline()
    {
        PlayerPrefs.DeleteKey(ServerKey);
        PlayerPrefs.DeleteKey(StudentKey);
        student = "";
        game.PlayOffline();
        message = "Playing offline.";
    }

    void OnGUI()
    {
        float k = Mathf.Max(1f, Screen.height / 720f);
        GUI.matrix = Matrix4x4.Scale(new Vector3(k, k, 1));
        var area = new Rect(10, 10, open ? 380 : 130, open ? 215 : 36);
        if (Event.current.type == EventType.Repaint) PointerOverPanel = area.Contains(Event.current.mousePosition);
        GUILayout.BeginArea(area, GUI.skin.box);
        if (GUILayout.Button(open ? "Close" : "MoveMinds link")) open = !open;
        if (open)
        {
            GUILayout.Label("Laptop 1 address (same Wi-Fi), e.g. 192.168.1.20");
            server = GUILayout.TextField(server, 80);
            GUILayout.Label("Student UserID, e.g. MM-STDA");
            student = GUILayout.TextField(student, 12);
            GUILayout.BeginHorizontal();
            if (GUILayout.Button("Connect")) Connect(true);
            if (GUILayout.Button("Play offline")) PlayOffline();
            GUILayout.EndHorizontal();
            GUILayout.Label(message);
        }
        GUILayout.EndArea();
    }
}
