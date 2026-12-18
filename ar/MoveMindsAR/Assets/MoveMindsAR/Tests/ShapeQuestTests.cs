// Play-mode checks of the game rules in the preview scene. They do NOT test Vuforia tracking:
// that needs a real camera and the printed card.
using System.Collections;
using System.IO;
using System.Linq;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.TestTools;

public class ShapeQuestTests
{
    ShapeQuestAR game;

    [UnitySetUp]
    public IEnumerator Load()
    {
#if UNITY_EDITOR
        yield return UnityEditor.SceneManagement.EditorSceneManager.LoadSceneAsyncInPlayMode(
            "Assets/MoveMindsAR/Scenes/CardPreview.unity", new LoadSceneParameters(LoadSceneMode.Single));
#else
        yield return SceneManager.LoadSceneAsync("CardPreview");
#endif
        yield return null;
        game = Object.FindObjectOfType<ShapeQuestAR>();
    }

    ShapeTap Wrong() { return game.OnCard.First(s => s != game.Target); }

    [UnityTest]
    public IEnumerator ThreeShapesRestOnTheCard()
    {
        Assert.AreEqual(3, game.OnCard.Count);
        foreach (var s in game.OnCard)
        {
            var b = s.GetComponent<Renderer>().bounds;
            Assert.AreEqual(0f, b.min.y, 0.001f, s.shapeName + " must touch the card");
            Assert.Less(Mathf.Abs(b.center.x) + b.extents.x, 0.15f, s.shapeName + " must be inside the card");
        }
        var xs = game.OnCard.Select(s => s.transform.position.x).OrderBy(x => x).ToArray();
        for (int i = 1; i < xs.Length; i++) Assert.Greater(xs[i] - xs[i - 1], 0.06f, "shapes must not overlap");
        yield return null;
    }

    [UnityTest]
    public IEnumerator RightTapScoresAndAsksTheNextQuestion()
    {
        var first = game.Target;
        Assert.IsTrue(game.Tap(first));
        Assert.AreEqual(1, game.Score);
        Assert.IsFalse(game.Tap(first), "a second tap on a solved question must not count");
        yield return new WaitForSeconds(1.8f);
        Assert.AreNotEqual(first, game.Target);
        StringAssert.Contains(game.Target.shapeName, game.question.text);
    }

    [UnityTest]
    public IEnumerator WrongTapNamesTheShapeAndKeepsTheQuestion()
    {
        var target = game.Target;
        var wrong = Wrong();
        Assert.IsTrue(game.Tap(wrong));
        Assert.AreEqual(0, game.Score);
        StringAssert.Contains(wrong.shapeName, game.feedback.text);
        Assert.AreEqual(target, game.Target);
        yield return null;
    }

    [UnityTest]
    public IEnumerator TapsAreIgnoredWhileTheCardIsLost()
    {
        game.SetTracked(false);
        Assert.IsFalse(game.Tap(game.Target));
        Assert.AreEqual(0, game.Asked);
        StringAssert.Contains("Point the camera", game.feedback.text);
        yield return null;
    }

    [UnityTest]
    public IEnumerator StudentContextSetsNameAndNumberOfShapes()
    {
        game.ApplyContext("{\"name\":\"Student A\",\"levels\":{\"shapes\":\"medium\"}}");
        Assert.AreEqual(4, game.OnCard.Count);
        StringAssert.Contains("Student A", game.question.text);
        game.ApplyContext("{\"name\":\"Student B\",\"levels\":{\"shapes\":\"easy\"}}");
        Assert.AreEqual(3, game.OnCard.Count);
        yield return null;
    }

    [TestCase("192.168.1.20", "http://192.168.1.20:8010")]
    [TestCase(" http://192.168.1.20:8010/ ", "http://192.168.1.20:8010")]
    [TestCase("192.168.1.20:9000", "http://192.168.1.20:9000")]
    [TestCase("localhost:8010", "")]
    [TestCase("http://127.0.0.1", "")]
    [TestCase("", "")]
    public void LaptopAddressIsCleaned(string typed, string expected)
    {
        string error;
        Assert.AreEqual(expected, ConnectionPanel.CleanAddress(typed, out error));
        Assert.AreEqual(expected == "", error != "");
    }

    [UnityTest]
    public IEnumerator UnreachableLaptopKeepsTheGameRunning()
    {
        string result = null;
        game.Connect("http://127.0.0.1:9", "MM-STDA", r => result = r);
        float end = Time.realtimeSinceStartup + 10;
        while (result == null && Time.realtimeSinceStartup < end) yield return null;
        StringAssert.Contains("offline", result);
        Assert.IsTrue(game.Tap(game.Target));
    }

    [UnityTest]
    public IEnumerator EveryShapeCanBeHitFromTheCameraAndIsDrawn()
    {
        game.ApplyContext("{\"name\":\"\",\"levels\":{\"shapes\":\"hard\"}}");
        yield return new WaitForFixedUpdate();
        var cam = Camera.main;
        foreach (var s in game.OnCard)
        {
            RaycastHit hit;
            var ray = new Ray(cam.transform.position, s.GetComponent<Renderer>().bounds.center - cam.transform.position);
            Assert.IsTrue(Physics.Raycast(ray, out hit));
            Assert.AreEqual(s, hit.collider.GetComponent<ShapeTap>());
        }
        var rt = new RenderTexture(1280, 720, 24);
        cam.targetTexture = rt;
        yield return null;
        cam.Render();
        RenderTexture.active = rt;
        var tex = new Texture2D(1280, 720, TextureFormat.RGB24, false);
        tex.ReadPixels(new Rect(0, 0, 1280, 720), 0, 0);
        Directory.CreateDirectory("Logs");
        File.WriteAllBytes("Logs/preview.png", tex.EncodeToPNG());
        cam.targetTexture = null;
        RenderTexture.active = null;
    }
}
