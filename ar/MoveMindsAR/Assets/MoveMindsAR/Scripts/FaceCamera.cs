using UnityEngine;

/// <summary>Keeps a floating label readable: it turns to face the AR camera every frame.</summary>
public class FaceCamera : MonoBehaviour
{
    void LateUpdate()
    {
        var cam = Camera.main;
        if (cam == null) return;
        transform.rotation = Quaternion.LookRotation(transform.position - cam.transform.position, cam.transform.up);
    }
}
