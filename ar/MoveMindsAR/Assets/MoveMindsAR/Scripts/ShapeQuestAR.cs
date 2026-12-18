// MoveMinds AR "Shape Quest": several 3D shapes stand ON a real, flat printed card (the course
// Vuforia image target "8q9pe", 300 x 210). A question floats above the card; the child taps
// the right shape.
//
// The shapes are children of the Image Target, so they are placed relative to the physical
// surface and move with it. The scene is made by the menu MoveMinds > Build AR scene.
// This class does not use Vuforia: VuforiaCardTracker calls SetTracked().
using System.Collections;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Networking;

public class ShapeQuestAR : MonoBehaviour
{
    [Header("Objects on the card")]
    public ShapeTap[] shapes = new ShapeTap[0];
    public TextMesh question, feedback;
    [Tooltip("Width of the card in scene units")]
    public float cardWidth = 0.30f;

    const string CardLost = "Point the camera at the stones card";

    readonly List<ShapeTap> onCard = new List<ShapeTap>();
    readonly Dictionary<ShapeTap, Vector3> home = new Dictionary<ShapeTap, Vector3>();
    string studentName = "";
    bool solved; // the current question is answered; wait for the next one

    public bool Tracked { get; private set; }
    public int Score { get; private set; }
    public int Asked { get; private set; }
    public ShapeTap Target { get; private set; }
    public IReadOnlyList<ShapeTap> OnCard { get { return onCard; } }

    void Awake()
    {
        foreach (var s in shapes) home[s] = s.transform.localPosition;
        Setup(3);
    }

    // ---- Student context from MoveMinds on the other laptop (optional, see ConnectionPanel) ----

    public void Connect(string server, string studentId, System.Action<string> report)
    {
        StartCoroutine(LoadContext(server, studentId, report));
    }

    public void PlayOffline()
    {
        studentName = "";
        Setup(3);
    }

    [System.Serializable] class Levels { public string shapes = null; }
    [System.Serializable] class Context { public string name = null; public Levels levels = null; }

    IEnumerator LoadContext(string server, string studentId, System.Action<string> report)
    {
        using (var req = UnityWebRequest.Get(server + "/api/context/" + UnityWebRequest.EscapeURL(studentId)))
        {
            req.timeout = 5;
            yield return req.SendWebRequest();
            if (req.result == UnityWebRequest.Result.Success)
            {
                ApplyContext(req.downloadHandler.text);
                report("Connected: " + studentName + ", " + onCard.Count + " shapes.");
            }
            else if (req.responseCode == 404 || req.responseCode == 422)
                report("Laptop 1 answered, but this is not a student's UserID.");
            else
                report("Cannot reach Laptop 1 (" + req.error + "). The game continues offline.");
        }
    }

    /// <summary>Easy = 3 shapes, medium and hard = 4; greets the student by name.</summary>
    public void ApplyContext(string json)
    {
        var ctx = JsonUtility.FromJson<Context>(json);
        if (ctx == null) return;
        studentName = ctx.name ?? "";
        string level = ctx.levels != null ? ctx.levels.shapes : null;
        Setup(level == "medium" || level == "hard" ? 4 : 3);
    }

    // ---- Game ---------------------------------------------------------------------------------

    /// <summary>Picks which shapes stand on the card, spreads them over it and asks a question.</summary>
    public void Setup(int count)
    {
        StopAllCoroutinesOnShapes();
        onCard.Clear();
        var pool = new List<ShapeTap>(shapes);
        while (pool.Count > 0)
        {
            int k = Random.Range(0, pool.Count);
            bool use = onCard.Count < count;
            pool[k].gameObject.SetActive(use);
            if (use) onCard.Add(pool[k]);
            pool.RemoveAt(k);
        }
        for (int i = 0; i < onCard.Count; i++)
        {
            float x = onCard.Count == 1 ? 0 : Mathf.Lerp(-0.35f, 0.35f, i / (float)(onCard.Count - 1));
            var p = home[onCard[i]];
            p.x = x * cardWidth;
            home[onCard[i]] = p;
            onCard[i].transform.localPosition = p;
        }
        NextQuestion();
    }

    void NextQuestion()
    {
        if (onCard.Count == 0) return;
        solved = false;
        var last = Target;
        do Target = onCard[Random.Range(0, onCard.Count)]; while (Target == last && onCard.Count > 1);
        string hello = string.IsNullOrEmpty(studentName) ? "" : "Hi " + studentName + "! ";
        question.text = hello + "Tap the " + Target.shapeName + "!";
        ShowStatus();
    }

    void ShowStatus()
    {
        feedback.text = !Tracked ? CardLost : Asked == 0 ? "Tap a shape" : "Stars: " + Score + " / " + Asked;
    }

    public void SetTracked(bool tracked)
    {
        Tracked = tracked;
        ShowStatus();
    }

    /// <summary>Returns true when the tap counted (card seen and the question still open).</summary>
    public bool Tap(ShapeTap shape)
    {
        if (!Tracked || solved || shape == null || !onCard.Contains(shape)) return false;
        Asked++;
        if (shape == Target)
        {
            Score++;
            solved = true;
            feedback.text = "Well done! Stars: " + Score + " / " + Asked;
            StartCoroutine(Animate(shape, true));
            Invoke(nameof(NextQuestion), 1.5f);
        }
        else
        {
            feedback.text = "That is the " + shape.shapeName + ". Try again!";
            StartCoroutine(Animate(shape, false));
        }
        return true;
    }

    void Update()
    {
        if (ConnectionPanel.PointerOverPanel) return;
        // Touch on phones, mouse in the editor with a webcam.
        Vector3 p;
        if (Input.touchCount > 0)
        {
            if (Input.GetTouch(0).phase != TouchPhase.Began) return;
            p = Input.GetTouch(0).position;
        }
        else if (Input.GetMouseButtonDown(0)) p = Input.mousePosition;
        else return;
        var cam = Camera.main;
        RaycastHit hit;
        if (cam != null && Physics.Raycast(cam.ScreenPointToRay(p), out hit, Mathf.Infinity))
            Tap(hit.collider.GetComponent<ShapeTap>());
    }

    void StopAllCoroutinesOnShapes()
    {
        CancelInvoke(nameof(NextQuestion));
        foreach (var s in shapes)
        {
            s.transform.localPosition = home[s];
            s.transform.localRotation = Quaternion.identity;
        }
    }

    /// <summary>Right: jump and spin. Wrong: shake. Always ends back at the shape's place on the card.</summary>
    IEnumerator Animate(ShapeTap shape, bool right)
    {
        var t = shape.transform;
        for (float k = 0; k < 1f; k += Time.deltaTime * 2.5f)
        {
            t.localPosition = home[shape] + (right
                ? Vector3.up * Mathf.Sin(k * Mathf.PI) * cardWidth * 0.15f
                : Vector3.right * Mathf.Sin(k * Mathf.PI * 6) * cardWidth * 0.02f);
            if (right) t.localRotation = Quaternion.Euler(0, 360f * k, 0);
            yield return null;
        }
        t.localPosition = home[shape];
        t.localRotation = Quaternion.identity;
    }
}
