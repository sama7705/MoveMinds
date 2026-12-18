using System;
using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;

/// <summary>Makes the shape-quest objects and the preview scene (no camera or Vuforia needed).</summary>
public static partial class MoveMindsBuilder
{
    public const string Root = "Assets/MoveMindsAR";
    public const string PreviewScene = Root + "/Scenes/CardPreview.unity";

    /// <summary>Four shapes and two labels as children of the card, sized from the card width.</summary>
    public static ShapeQuestAR AddShapeQuest(Transform card, float width)
    {
        var board = new GameObject("ShapeQuest");
        board.transform.SetParent(card, false);
        var game = board.AddComponent<ShapeQuestAR>();
        game.cardWidth = width;
        float u = width / 0.30f; // sizes below are for a 30 cm card
        game.shapes = new[]
        {
            Shape(board, "cube", PrimitiveType.Cube, new Color(0.49f, 0.36f, 1f), new Vector3(0.05f, 0.05f, 0.05f) * u, 0.5f),
            Shape(board, "ball", PrimitiveType.Sphere, new Color(1f, 0.55f, 0.2f), new Vector3(0.055f, 0.055f, 0.055f) * u, 0.5f),
            Shape(board, "cylinder", PrimitiveType.Cylinder, new Color(0.2f, 0.7f, 0.5f), new Vector3(0.045f, 0.03f, 0.045f) * u, 1f),
            Shape(board, "capsule", PrimitiveType.Capsule, new Color(0.95f, 0.35f, 0.5f), new Vector3(0.035f, 0.03f, 0.035f) * u, 1f),
        };
        game.question = Label(board, "Question", new Vector3(0, 0.135f, 0.05f) * u, 0.0035f * u, Color.white);
        game.feedback = Label(board, "Feedback", new Vector3(0, 0.105f, 0.05f) * u, 0.0028f * u, new Color(1f, 0.85f, 0.3f));
        board.AddComponent<ConnectionPanel>().game = game;
        return game;
    }

    static ShapeTap Shape(GameObject parent, string name, PrimitiveType type, Color color, Vector3 scale, float halfHeight)
    {
        var go = GameObject.CreatePrimitive(type);
        go.name = "Shape_" + name;
        go.transform.SetParent(parent.transform, false);
        go.transform.localScale = scale;
        go.transform.localPosition = new Vector3(0, scale.y * halfHeight, 0); // rests on the card
        go.GetComponent<Renderer>().sharedMaterial = Material(name, color, null);
        var tap = go.AddComponent<ShapeTap>();
        tap.shapeName = name;
        return tap;
    }

    static TextMesh Label(GameObject parent, string name, Vector3 pos, float size, Color color)
    {
        var go = new GameObject(name);
        go.transform.SetParent(parent.transform, false);
        go.transform.localPosition = pos;
        go.AddComponent<FaceCamera>();
        var t = go.AddComponent<TextMesh>();
        t.font = Resources.GetBuiltinResource<Font>("Arial.ttf");
        go.GetComponent<MeshRenderer>().sharedMaterial = t.font.material; // without this nothing is drawn
        t.anchor = TextAnchor.MiddleCenter;
        t.alignment = TextAlignment.Center;
        t.characterSize = size;
        t.fontSize = 64;
        t.color = color;
        t.text = name;
        return t;
    }

    static Material Material(string name, Color color, Texture texture)
    {
        Directory.CreateDirectory(Root + "/Materials");
        string path = Root + "/Materials/" + name + ".mat";
        var m = AssetDatabase.LoadAssetAtPath<Material>(path);
        if (m == null) { m = new Material(Shader.Find("Standard")); AssetDatabase.CreateAsset(m, path); }
        m.color = color;
        m.mainTexture = texture;
        EditorUtility.SetDirty(m);
        return m;
    }

    [MenuItem("MoveMinds/Build preview scene (no camera)")]
    public static void BuildPreviewScene()
    {
        var scene = EditorSceneManager.NewScene(NewSceneSetup.DefaultGameObjects, NewSceneMode.Single);
        var card = GameObject.CreatePrimitive(PrimitiveType.Cube);
        card.name = "VirtualCard (stands in for the printed card)";
        card.transform.localScale = new Vector3(0.30f, 0.001f, 0.21f);
        card.transform.position = new Vector3(0, -0.0005f, 0);
        card.GetComponent<Renderer>().sharedMaterial = Material("preview_card", new Color(0.55f, 0.55f, 0.55f), null);
        var anchor = new GameObject("CardAnchor");
        var game = AddShapeQuest(anchor.transform, 0.30f);
        anchor.AddComponent<PreviewCard>().game = game;
        var cam = Camera.main;
        cam.transform.position = new Vector3(0, 0.28f, -0.36f);
        cam.transform.LookAt(new Vector3(0, 0.05f, 0));
        cam.nearClipPlane = 0.01f;
        cam.clearFlags = CameraClearFlags.SolidColor;
        cam.backgroundColor = new Color(0.16f, 0.17f, 0.25f);
        Save(scene, PreviewScene);
        // Listed (not enabled) so it never goes into the phone app.
        if (!Array.Exists(EditorBuildSettings.scenes, x => x.path == PreviewScene))
        {
            var list = new System.Collections.Generic.List<EditorBuildSettingsScene>(EditorBuildSettings.scenes);
            list.Add(new EditorBuildSettingsScene(PreviewScene, false));
            EditorBuildSettings.scenes = list.ToArray();
        }
    }

    static void Save(UnityEngine.SceneManagement.Scene scene, string path)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(path));
        AssetDatabase.SaveAssets();
        if (!EditorSceneManager.SaveScene(scene, path)) throw new Exception("Could not save " + path);
        Debug.Log("MoveMinds: saved " + path);
    }
}
