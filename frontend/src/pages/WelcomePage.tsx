import { useNavigate } from 'react-router-dom';
import owlHero from '../assets/owl-hero.png';
import { CAMERA_ERROR_STATES, useCamera } from '../camera/CameraContext';
import { AppHeader } from '../components/AppHeader';
import { CameraPermissionHelp } from '../components/CameraPermissionHelp';
import { DwellButton } from '../components/DwellButton';

export function WelcomePage() {
  const navigate = useNavigate();
  const { status } = useCamera();
  const needsAdult = status === 'requesting' || CAMERA_ERROR_STATES.includes(status);

  return (
    <>
      <AppHeader />
      <main className="grid grid-cols-1 items-center gap-12 lg:grid-cols-[1fr_39rem] px-6 lg:px-[4.25rem] pb-16 pt-10">
        <section>
          <span className="inline-block rounded-full bg-sun px-5 py-2.5 text-[1.1rem] font-medium text-ink">
            For explorers aged 6–10 ⭐
          </span>
          <h1 className="mt-10 text-[5.25rem] font-bold leading-none tracking-tight text-brand">MoveMinds</h1>
          <p className="mt-8 text-[2.25rem] font-bold leading-tight text-ink">Move your body. Train your mind!</p>
          <p className="mt-6 max-w-[40rem] text-[1.4rem] leading-relaxed text-muted">
            A fun learning adventure where your movements help you answer questions and earn stars.
          </p>

          {/* Gesture-only: the child holds their hand over the button. */}
          <DwellButton
            onSelect={() => navigate('/setup')}
            className="mt-10 h-[6.5rem] w-[20.5rem] rounded-[1.75rem] bg-brand text-[2.5rem] font-bold text-white shadow-lg shadow-brand/25"
          >
            ▶ Let's Play!
          </DwellButton>

          {needsAdult ? (
            <CameraPermissionHelp className="mt-8 max-w-[40rem]" />
          ) : (
            <p className="mt-8 text-[1.15rem] leading-relaxed text-muted">
              ✋ Play using your camera and simple hand movements.
              <br />
              {status === 'active'
                ? 'Raise your hand, move the yellow hand onto a button and hold it still.'
                : 'Once the camera is on, hover your hand over a button and hold it.'}
            </p>
          )}

          {/* Teacher-facing link: a gesture target, and also clickable for adults. */}
          <DwellButton
            onSelect={() => navigate('/rationale')}
            adultClick
            className="mt-6 rounded-lg px-1 py-2 text-[1.1rem] font-medium text-brand hover:underline"
          >
            For teachers &amp; evaluators: HCI Design Rationale →
          </DwellButton>
          {/* Adults only: opens the PIN sign-in for the teacher / admin interface. */}
          <DwellButton
            onSelect={() => navigate('/teacher')}
            adultClick
            className="ml-2 mt-2 rounded-lg px-1 py-2 text-[1.1rem] font-medium text-brand hover:underline"
            data-testid="teacher-link"
          >
            Teacher / admin sign-in →
          </DwellButton>
        </section>

        <section className="relative grid aspect-[700/740] place-items-center rounded-[2.5rem] bg-lavender p-8">
          <img src={owlHero} alt="Purple owl surrounded by numbers, letters, books, shapes and planets" className="w-full rounded-xl" />
        </section>
      </main>
    </>
  );
}
