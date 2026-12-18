using UnityEngine;

/// <summary>Preview scene only: counts the card as always seen, so the game can be tried without a camera. Not AR.</summary>
public class PreviewCard : MonoBehaviour
{
    public ShapeQuestAR game;
    void Start() { game.SetTracked(true); }
}
