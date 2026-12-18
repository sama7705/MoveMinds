#if MOVEMINDS_VUFORIA_9
using System;
using System.Globalization;
using System.IO;
using System.Xml;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using Vuforia;

/// <summary>Makes the real AR scene (AR camera + course image target + shapes) and the Android app.</summary>
public static partial class MoveMindsBuilder
{
    public const string ArScene = Root + "/Scenes/ShapeQuestAR.unity";
    const string Database = "Assets/StreamingAssets/Vuforia/HCI.xml";
    const string TargetName = "8q9pe";

    [MenuItem("MoveMinds/Build AR scene")]
    public static void BuildArScene()
    {
        if (!File.Exists(Database))
            throw new Exception("Import the course package \"HCI (1).unitypackage\" first (Assets > Import Package).");
        var size = TargetSize();
        var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);

        var light = new GameObject("Directional Light").AddComponent<Light>();
        light.type = LightType.Directional;
        light.transform.rotation = Quaternion.Euler(50, -30, 0);

        var camGo = new GameObject("ARCamera") { tag = "MainCamera" };
        var cam = camGo.AddComponent<Camera>();
        cam.clearFlags = CameraClearFlags.SolidColor;
        cam.backgroundColor = Color.black;
        cam.nearClipPlane = size.x / 100f;
        cam.farClipPlane = size.x * 50f; // the card is 300 units wide in the course database
        camGo.AddComponent<AudioListener>();
        camGo.AddComponent<VuforiaBehaviour>();
        camGo.AddComponent<DefaultInitializationErrorHandler>();

        var card = new GameObject("ImageTarget_" + TargetName);
        var target = card.AddComponent<ImageTargetBehaviour>();
        var so = new SerializedObject(target);
        Set(so, "mTrackableName", p => p.stringValue = TargetName);
        Set(so, "mDataSetPath", p => p.stringValue = "Vuforia/HCI.xml");
        Set(so, "mInitializedInEditor", p => p.boolValue = true);
        Set(so, "mImageTargetType", p => p.enumValueIndex = 0); // predefined, from the database
        Set(so, "mAspectRatio", p => p.floatValue = size.y / size.x);
        Set(so, "mWidth", p => p.floatValue = size.x);
        Set(so, "mHeight", p => p.floatValue = size.y);
        so.ApplyModifiedPropertiesWithoutUndo();

        // Hides the shapes while the card is not seen.
        card.AddComponent<DefaultTrackableEventHandler>().StatusFilter =
            DefaultTrackableEventHandler.TrackingStatusFilter.Tracked_ExtendedTracked;
        var game = AddShapeQuest(card.transform, size.x);
        card.AddComponent<VuforiaCardTracker>().game = game;

        Save(scene, ArScene);
        EditorBuildSettings.scenes = new[]
        {
            new EditorBuildSettingsScene(ArScene, true),
            new EditorBuildSettingsScene(PreviewScene, false),
        };
    }

    static void Set(SerializedObject so, string name, Action<SerializedProperty> set)
    {
        var p = so.FindProperty(name);
        if (p == null) throw new Exception("Vuforia field not found: " + name);
        set(p);
    }

    static Vector2 TargetSize()
    {
        var xml = new XmlDocument();
        xml.Load(Database);
        var node = xml.SelectSingleNode("//ImageTarget[@name='" + TargetName + "']");
        var s = node.Attributes["size"].Value.Split(' ');
        return new Vector2(float.Parse(s[0], CultureInfo.InvariantCulture), float.Parse(s[1], CultureInfo.InvariantCulture));
    }
}
#endif
