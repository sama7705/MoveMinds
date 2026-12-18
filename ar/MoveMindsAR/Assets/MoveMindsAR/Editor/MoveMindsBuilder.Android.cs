using System;
using System.IO;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEngine;

public static partial class MoveMindsBuilder
{
    public static void ConfigurePlayer()
    {
        PlayerSettings.companyName = "MoveMinds";
        PlayerSettings.productName = "MoveMinds AR";
        PlayerSettings.defaultInterfaceOrientation = UIOrientation.AutoRotation;
        PlayerSettings.SetApplicationIdentifier(BuildTargetGroup.Android, "com.moveminds.shapequest");
        PlayerSettings.Android.minSdkVersion = AndroidSdkVersions.AndroidApiLevel26;
        PlayerSettings.SetScriptingBackend(BuildTargetGroup.Android, ScriptingImplementation.IL2CPP);
        PlayerSettings.Android.targetArchitectures = AndroidArchitecture.ARM64;
        PlayerSettings.SetUseDefaultGraphicsAPIs(BuildTarget.Android, false);
        PlayerSettings.SetGraphicsAPIs(BuildTarget.Android, new[] { UnityEngine.Rendering.GraphicsDeviceType.OpenGLES3 });
        PlayerSettings.Android.forceInternetPermission = true; // optional link to the MoveMinds server
        AssetDatabase.SaveAssets();
    }

    [MenuItem("MoveMinds/Build Android app")]
    public static void BuildAndroid()
    {
        ConfigurePlayer();
        Directory.CreateDirectory("Builds");
        var report = BuildPipeline.BuildPlayer(new[] { "Assets/MoveMindsAR/Scenes/ShapeQuestAR.unity" },
            "Builds/MoveMindsAR.apk", BuildTarget.Android, BuildOptions.None);
        if (report.summary.result != BuildResult.Succeeded) throw new Exception("Android build failed: " + report.summary.result);
        Debug.Log("MoveMinds: APK built, bytes " + report.summary.totalSize);
    }
}
