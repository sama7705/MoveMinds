using System;
using System.IO;
using UnityEditor;
using UnityEditor.TestTools.TestRunner.Api;
using UnityEngine;

/// <summary>One click: player settings, both scenes, then the play-mode tests. Results go to Logs/.</summary>
public static class MoveMindsSetup
{
    const string ResultFile = "Logs/moveminds-tests.txt";

    [MenuItem("MoveMinds/Set up and test everything", false, 0)]
    static void Run()
    {
        Directory.CreateDirectory("Logs");
        File.WriteAllText(ResultFile, "Started " + DateTime.Now + "\n");
        try
        {
            MoveMindsBuilder.ConfigurePlayer();
            MoveMindsBuilder.BuildPreviewScene();
#if MOVEMINDS_VUFORIA_9
            MoveMindsBuilder.BuildArScene();
            Note("AR scene built with Vuforia.");
#else
            Note("Vuforia 9 not found: the AR scene was NOT built.");
#endif
        }
        catch (Exception e)
        {
            Note("SET-UP FAILED: " + e);
            throw;
        }
        ScriptableObject.CreateInstance<TestRunnerApi>().Execute(
            new ExecutionSettings(new Filter { testMode = TestMode.PlayMode, assemblyNames = new[] { "MoveMindsAR.Tests" } }));
    }

    static void Note(string line) { File.AppendAllText(ResultFile, line + "\n"); }

    // Registered on every load, because play mode reloads the scripts.
    [InitializeOnLoadMethod]
    static void Register() { ScriptableObject.CreateInstance<TestRunnerApi>().RegisterCallbacks(new Results()); }

    class Results : ICallbacks
    {
        public void RunStarted(ITestAdaptor tests) { }
        public void TestStarted(ITestAdaptor test) { }

        public void TestFinished(ITestResultAdaptor r)
        {
            if (!r.Test.IsSuite) Note(r.TestStatus + "  " + r.Test.Name + (string.IsNullOrEmpty(r.Message) ? "" : "  " + r.Message));
        }

        public void RunFinished(ITestResultAdaptor r)
        {
            string line = "FINISHED: " + r.PassCount + " passed, " + r.FailCount + " failed, " + r.SkipCount + " skipped";
            Note(line);
            Debug.Log("MoveMinds tests " + line);
        }
    }
}
