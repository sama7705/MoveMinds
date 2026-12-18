// MoveMinds AR "Shape Quest": several 3D shapes stand ON a real, flat printed card (the course
// Vuforia image target "8q9pe", the 300 x 210 mm stones card from HCI (1).unitypackage) lying on a
// table. A question floats above the card; the child taps the right shape.
//
// Attach to the ImageTarget GameObject (see ar/README.md). Everything is created as children of
// the target, so the shapes are positioned relative to the physical surface and move with it.
// Vuforia 10.x API (ObserverBehaviour / TargetStatus).
using System.Collections;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Networking;
using Vuforia;

public class ShapeQuestAR : MonoBehaviour
{
    [Header("Optional: MoveMinds server for the student's context (level, name)")]
    [Tooltip("e.g. http://192.168.1.20:8000 (the PC running the backend, same Wi-Fi). Empty = offline.")]
    public string serverUrl = "";
    [Tooltip("Student UserID, e.g. MM-STDA. Empty = guest.")]
    public string studentId = "";

    [Header("Card size in metres (8q9pe target = 0.30 x 0.21)")]
    public Vector2 cardSize = new Vector2(0.30f, 0.21f);

    class ShapeDef
    {
        public string name;          // what the child hears/reads
        public PrimitiveType type;
        public Color color;
        public Vector3 scale;
        public ShapeDef(string n, PrimitiveType t, Color c, Vector3 s) { name = n; type = t; color = c; scale = s; }
    }

    static readonly ShapeDef[] AllShapes =
    {
        new ShapeDef("cube", PrimitiveType.Cube, new Color(0.49f, 0.36f, 1f), new Vector3(0.05f, 0.05f, 0.05f)),
        new ShapeDef("ball (sphere)", PrimitiveType.Sphere, new Color(1f, 0.55f, 0.2f), new Vector3(0.055f, 0.055f, 0.055f)),
        new ShapeDef("cylinder", PrimitiveType.Cylinder, new Color(0.2f, 0.7f, 0.5f), new Vector3(0.045f, 0.03f, 0.045f)),
        new ShapeDef("capsule", PrimitiveType.Capsule, new Color(0.95f, 0.35f, 0.5f), new Vector3(0.035f, 0.03f, 0.035f)),
    };

    readonly List<GameObject> shapes = new List<GameObject>();
    readonly List<ShapeDef> onCard = new List<ShapeDef>();
    TextMesh question, feedback;
    GameObject board;
    ShapeDef target;
    int shapeCount = 3; // easy: 3 shapes; medium/hard: 4
    int score, asked;
    bool tracked;
    string studentName = "";

    float unit = 1f; // scene units per metre of a 30 cm card (the database may store 300 = mm)

    void Awake()
    {
        var observer = GetComponent<ObserverBehaviour>();
        if (observer != null) observer.OnTargetStatusChanged += OnStatus;
        // Use the target's real size from the Vuforia database so the layout fits any unit choice.
        var image = GetComponent<ImageTargetBehaviour>();
        if (image != null && image.GetSize().x > 0) cardSize = image.GetSize();
        unit = cardSize.x / 0.30f;
    }

    IEnumerator Start()
    {
        if (!string.IsNullOrEmpty(serverUrl) && !string.IsNullOrEmpty(studentId))
            yield return LoadContext();
        BuildBoard();
        NextQuestion();
    }

    void OnDestroy()
    {
        var observer = GetComponent<ObserverBehaviour>();
        if (observer != null) observer.OnTargetStatusChanged -= OnStatus;
    }

    // ---- Student context from the MoveMinds backend (GET /api/context/{id}) -------------------

    [System.Serializable] class Levels { public string shapes; }
    [System.Serializable] class Context { public string name; public string role; public Levels levels; }

    IEnumerator LoadContext()
    {
        using (var req = UnityWebRequest.Get(serverUrl.TrimEnd('/') + "/api/context/" + studentId))
        {
            req.timeout = 4;
            yield return req.SendWebRequest();
            if (req.result != UnityWebRequest.Result.Success) { Debug.Log("MoveMinds context not loaded: " + req.error); yield break; }
            var ctx = JsonUtility.FromJson<Context>(req.downloadHandler.text);
            if (ctx == null) yield break;
            studentName = ctx.name ?? "";
            string level = ctx.levels != null ? ctx.levels.shapes : null;
            shapeCount = (level == "medium" || level == "hard") ? 4 : 3;
        }
    }

    // ---- Scene on the card --------------------------------------------------------------------

    void BuildBoard()
    {
        board = new GameObject("ShapeQuestBoard");
        board.transform.SetParent(transform, false); // relative to the physical card

        onCard.Clear();
        var pool = new List<ShapeDef>(AllShapes);
        for (int i = 0; i < shapeCount; i++)
        {
            int k = Random.Range(0, pool.Count);
            onCard.Add(pool[k]);
            pool.RemoveAt(k);
        }

        // Spread the shapes along the card's x axis, resting on its surface (y = half height).
        for (int i = 0; i < onCard.Count; i++)
        {
            var d = onCard[i];
            var go = GameObject.CreatePrimitive(d.type);
            go.name = "Shape_" + d.name;
            go.transform.SetParent(board.transform, false);
            go.transform.localScale = d.scale * unit;
            float x = Mathf.Lerp(-cardSize.x * 0.33f, cardSize.x * 0.33f, onCard.Count == 1 ? 0.5f : i / (float)(onCard.Count - 1));
            float halfHeight = (d.type == PrimitiveType.Cylinder || d.type == PrimitiveType.Capsule ? d.scale.y : d.scale.y / 2f) * unit;
            go.transform.localPosition = new Vector3(x, halfHeight, -cardSize.y * 0.1f);
            go.GetComponent<Renderer>().material.color = d.color;
            go.AddComponent<ShapeTap>().Init(this, d.name);
            shapes.Add(go);
        }

        question = MakeText("Question", new Vector3(0, 0.12f * unit, cardSize.y * 0.25f), 0.006f * unit, Color.white);
        feedback = MakeText("Feedback", new Vector3(0, 0.085f * unit, cardSize.y * 0.25f), 0.0045f * unit, new Color(1f, 0.85f, 0.3f));
    }

    TextMesh MakeText(string name, Vector3 localPos, float charSize, Color color)
    {
        var go = new GameObject(name);
        go.transform.SetParent(board.transform, false);
        go.transform.localPosition = localPos;
        go.AddComponent<FaceCamera>();
        var t = go.AddComponent<TextMesh>();
        t.anchor = TextAnchor.MiddleCenter;
        t.alignment = TextAlignment.Center;
        t.characterSize = charSize;
        t.fontSize = 64;
        t.color = color;
        return t;
    }

    void NextQuestion()
    {
        target = onCard[Random.Range(0, onCard.Count)];
        string hello = string.IsNullOrEmpty(studentName) ? "" : "Hi " + studentName + "! ";
        question.text = hello + "Tap the " + target.name + "!";
        feedback.text = asked == 0 ? "Point the camera at the stones card" : "Stars: " + score + " / " + asked;
    }

    public void Tapped(ShapeTap shape, string shapeName)
    {
        if (!tracked) return;
        asked++;
        if (shapeName == target.name)
        {
            score++;
            feedback.text = "Well done! Stars: " + score + " / " + asked;
            StartCoroutine(Bounce(shape.transform));
            StartCoroutine(AfterDelay(1.5f, NextQuestion));
        }
        else
        {
            feedback.text = "That is the " + shapeName + ". Try again!";
            StartCoroutine(Shake(shape.transform));
        }
    }

    void OnStatus(ObserverBehaviour behaviour, TargetStatus status)
    {
        tracked = status.Status == Status.TRACKED || status.Status == Status.EXTENDED_TRACKED;
        if (feedback != null && !tracked) feedback.text = "Card lost: point the camera at the stones card";
        else if (feedback != null && asked == 0) feedback.text = "Tap a shape";
    }

    void Update()
    {
        // Tap / click → which shape? (touch on phones, mouse in the editor with a webcam)
        Vector3? p = null;
        if (Input.touchCount > 0 && Input.GetTouch(0).phase == TouchPhase.Began) p = Input.GetTouch(0).position;
        else if (Input.GetMouseButtonDown(0)) p = Input.mousePosition;
        if (p == null || Camera.main == null) return;
        if (Physics.Raycast(Camera.main.ScreenPointToRay(p.Value), out var hit, Mathf.Infinity))
        {
            var tap = hit.collider.GetComponent<ShapeTap>();
            if (tap != null) tap.OnTap();
        }
    }

    static IEnumerator AfterDelay(float s, System.Action a) { yield return new WaitForSeconds(s); a(); }

    static IEnumerator Bounce(Transform t)
    {
        Vector3 start = t.localPosition;
        for (float k = 0; k < 1f; k += Time.deltaTime * 2.5f)
        {
            t.localPosition = start + Vector3.up * Mathf.Sin(k * Mathf.PI) * t.localScale.y * 0.8f;
            t.Rotate(Vector3.up, 360f * Time.deltaTime * 1.5f, Space.Self);
            yield return null;
        }
        t.localPosition = start;
    }

    static IEnumerator Shake(Transform t)
    {
        Vector3 start = t.localPosition;
        for (float k = 0; k < 1f; k += Time.deltaTime * 3f)
        {
            t.localPosition = start + Vector3.right * Mathf.Sin(k * Mathf.PI * 6) * t.localScale.x * 0.15f;
            yield return null;
        }
        t.localPosition = start;
    }
}

/// <summary>Marks a tappable shape (needs the primitive's collider).</summary>
public class ShapeTap : MonoBehaviour
{
    ShapeQuestAR game;
    string shapeName;
    public void Init(ShapeQuestAR g, string n) { game = g; shapeName = n; }
    public void OnTap() { game.Tapped(this, shapeName); }
}
