#if UNITY_EDITOR
using UnityEditor;
using UnityEngine;

/// <summary>Menu: MoveMinds → Add Shape Quest to selected Image Target.</summary>
public static class MoveMindsARMenu
{
    [MenuItem("MoveMinds/Add Shape Quest to selected Image Target")]
    static void Add()
    {
        var go = Selection.activeGameObject;
        if (go == null || go.GetComponent<Vuforia.ObserverBehaviour>() == null)
        {
            EditorUtility.DisplayDialog("MoveMinds AR", "Select the ImageTarget (database HCI, target 8q9pe) in the Hierarchy first.", "OK");
            return;
        }
        // Remove the course's sample child objects (e.g. the cube) so only the game is shown.
        for (int i = go.transform.childCount - 1; i >= 0; i--)
            Undo.DestroyObjectImmediate(go.transform.GetChild(i).gameObject);
        if (go.GetComponent<ShapeQuestAR>() == null) Undo.AddComponent<ShapeQuestAR>(go);
        Debug.Log("MoveMinds: Shape Quest added to " + go.name);
    }
}
#endif
