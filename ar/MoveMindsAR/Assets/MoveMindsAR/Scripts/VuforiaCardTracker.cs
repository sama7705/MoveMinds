#if MOVEMINDS_VUFORIA_9 || MOVEMINDS_VUFORIA_10
using UnityEngine;
using Vuforia;

/// <summary>On the Image Target: tells the game when the real printed card is seen or lost.
/// The project uses Vuforia 9.8.13; the course version 10.12.3 renamed these classes, so both are kept.</summary>
public class VuforiaCardTracker : MonoBehaviour
{
    public ShapeQuestAR game;

#if MOVEMINDS_VUFORIA_10
    ObserverBehaviour target;

    void Start()
    {
        target = GetComponent<ObserverBehaviour>();
        if (target != null) target.OnTargetStatusChanged += OnStatus;
    }

    void OnDestroy() { if (target != null) target.OnTargetStatusChanged -= OnStatus; }

    void OnStatus(ObserverBehaviour behaviour, TargetStatus s)
    {
        game.SetTracked(s.Status == Status.TRACKED || s.Status == Status.EXTENDED_TRACKED);
    }
#else
    TrackableBehaviour target;

    void Start()
    {
        target = GetComponent<TrackableBehaviour>();
        if (target != null) target.RegisterOnTrackableStatusChanged(OnStatus);
    }

    void OnDestroy() { if (target != null) target.UnregisterOnTrackableStatusChanged(OnStatus); }

    void OnStatus(TrackableBehaviour.StatusChangeResult r)
    {
        var s = r.NewStatus;
        game.SetTracked(s == TrackableBehaviour.Status.DETECTED || s == TrackableBehaviour.Status.TRACKED
                        || s == TrackableBehaviour.Status.EXTENDED_TRACKED);
    }
#endif
}
#endif
