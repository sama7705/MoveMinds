import { useNavigate } from 'react-router-dom';
import { DwellButton } from '../components/DwellButton';
import { Logo } from '../components/Logo';
import { StatusPill } from '../components/StatusPill';
import { DEV_TOOLS } from '../config';
import { cn } from '../lib/cn';

const PRINCIPLES = [
  { title: 'Navigation', where: 'Subject selection, gameplay, results', text: 'Large hand-hover targets let children move between subjects, questions and results without a mouse. Progress indicators show their current stage.' },
  { title: 'Familiarity', where: 'Home screen and subject cards', text: "Recognizable books, numbers, shapes, stars and hand icons connect the interface to children's everyday experiences." },
  { title: 'Consistency', where: 'All application screens', text: 'The same purple actions, rounded cards, yellow tracked-hand cursor and hold-to-select gesture make interactions predictable.' },
  { title: 'Error Prevention', where: 'Camera setup and answer selection', text: 'Start Learning stays locked until calibration succeeds; dwell-to-select reduces unintended choices caused by passing hand movements.' },
  { title: 'Feedback', where: 'Camera setup, answers and scoring', text: 'Tracking-status labels, circular hold progress, green/red answer states and earned stars immediately communicate system response.' },
  { title: 'Visual Clarity', where: 'Subject selection and gameplay', text: 'Large readable text, spacious answer cards, high-contrast states and one main task per screen reduce visual and cognitive load.' },
  { title: 'Flexibility & Efficiency', where: 'Comfort settings and game controls', text: 'Adjustable dwell duration, larger targets and optional sounds support different motor abilities while keeping gestures as primary input.' },
];

const PACT = [
  { key: 'P', label: 'PEOPLE', bg: 'bg-lavender', lead: 'Primary: children aged 6–10.', text: 'Children have varying reading skills, attention spans, motor coordination and familiarity with technology. Parents and teachers may assist with initial camera permissions and supervision.' },
  { key: 'A', label: 'ACTIVITIES', bg: 'bg-sun-soft', lead: 'Learn through movement.', text: 'Position in front of the camera; complete calibration; select Math, Words, Science or Shapes; hold a hand over an answer; receive feedback and stars; review results.' },
  { key: 'C', label: 'CONTEXT', bg: 'bg-mint', lead: 'Home or classroom learning.', text: 'Indoor spaces with adequate lighting, a functioning webcam and room for upper-body movement. Clutter, occlusion, distance and lighting can affect tracking; the interface gives recovery guidance.' },
  { key: 'T', label: 'TECHNOLOGY', bg: 'bg-sky-soft', lead: 'Camera-based interactive web application.', text: 'Webcam captures movement; MediaPipe hand landmarks support gesture tracking and dwell selection; proposed object detection/tracking supports physical-object activities.' },
];

const SCENARIO = [
  { title: 'Camera setup', text: 'A parent grants camera permission. Omar stands in view, raises his hand and sees the green Hand Detected status.', tag: 'Camera preview + hand landmarks' },
  { title: 'Movement test', text: 'Omar moves his hand to the yellow test target and holds still until the purple progress ring fills.', tag: 'Gesture dwell + progress ring' },
  { title: 'Choose a subject', text: 'Omar moves his hand over Math Adventures and holds it there. The game opens the mathematics activity.', tag: 'Hand-controlled subject card' },
  { title: 'Answer a question', text: 'The screen asks: What is 2 + 3? Omar holds his tracked hand over answer 5 to select it.', tag: 'Large answer cards + hand cursor' },
  { title: 'Receive feedback', text: 'Answer 5 turns green and a star is awarded. Omar uses the same hand-hold action to choose Next Question.', tag: 'Immediate visual feedback' },
  { title: 'Review results', text: 'After five questions, Omar sees 3/5 correct, three stars and 60% accuracy. He can replay or choose another subject by hand.', tag: 'Results + gesture navigation' },
];

function SectionHead({ eyebrow, title, sub }: { eyebrow: string; title: string; sub: string }) {
  return (
    <>
      <span className="inline-block rounded-full bg-lavender px-5 py-2.5 text-[1rem] font-bold text-brand">{eyebrow}</span>
      <h2 className="mt-6 text-[2.75rem] font-bold text-ink">{title}</h2>
      <p className="mt-2 text-[1.2rem] text-muted">{sub}</p>
    </>
  );
}

/** HCI Design Rationale for teachers & evaluators — content from the Phase 1 frames. */
export function RationalePage() {
  const navigate = useNavigate();
  return (
    <main className="mx-auto max-w-[90rem] px-6 lg:px-[4.25rem] py-10">
      <div className="flex items-center justify-between">
        <Logo />
        <div className="flex items-center gap-5">
          <StatusPill />
          {/* Developer mode only: hand-hold entry to the DollarPy Gesture Lab (route absent in production). */}
          {DEV_TOOLS && (
            <DwellButton data-testid="open-gesture-lab" onSelect={() => navigate('/dev/gestures')} className="min-h-[3.5rem] rounded-full bg-lavender px-7 text-[1.15rem] font-semibold text-brand shadow-sm">
              🧪 Gesture Lab (dev)
            </DwellButton>
          )}
          <DwellButton onSelect={() => navigate('/')} adultClick className="min-h-[3.5rem] rounded-full bg-white px-7 text-[1.15rem] font-semibold text-ink shadow-sm">
            ⌂ Back to Home
          </DwellButton>
        </div>
      </div>

      <section className="mt-12">
        <SectionHead eyebrow="PHASE 1 • HCI PRINCIPLES" title="HCI Design Principles" sub="Where each Lab 2 usability principle appears in MoveMinds, and why it matters." />
        <ol className="mt-10 flex flex-col gap-4">
          {PRINCIPLES.map((p, i) => (
            <li key={p.title} className="grid grid-cols-[4rem_1fr] items-start lg:grid-cols-[4rem_1fr_1.45fr] gap-6 rounded-[1.5rem] bg-white px-5 py-6">
              <span className={cn('grid h-14 w-14 place-items-center rounded-2xl text-[1.3rem] font-bold text-brand', i % 2 ? 'bg-lavender' : 'bg-mint')}>
                {String(i + 1).padStart(2, '0')}
              </span>
              <div>
                <h3 className="text-[1.6rem] font-bold text-ink">{p.title}</h3>
                <p className="mt-1 text-[1rem] font-bold text-brand">WHERE: {p.where}</p>
              </div>
              <p className="col-start-2 text-[1.1rem] leading-relaxed text-muted lg:col-start-3 lg:row-start-1">{p.text}</p>
            </li>
          ))}
        </ol>
        <p className="mt-6 text-[1.05rem] font-bold text-brand">
          Interaction requirement: camera-based hand tracking and dwell selection. No mouse, keyboard or touchscreen is used as the primary input.
        </p>
      </section>

      <section className="mt-20">
        <SectionHead eyebrow="PHASE 1 • PACT" title="PACT Analysis" sub="People • Activities • Context • Technology" />
        <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-2">
          {PACT.map((p) => (
            <article key={p.key} className="rounded-[1.75rem] bg-white p-6">
              <h3 className={cn('rounded-2xl px-5 py-4 text-[1.3rem] font-bold text-ink', p.bg)}>
                {p.key}&nbsp;&nbsp;{p.label}
              </h3>
              <p className="mt-6 px-2 text-[1.6rem] font-bold text-brand">{p.lead}</p>
              <p className="mt-4 px-2 text-[1.15rem] leading-relaxed text-muted">{p.text}</p>
            </article>
          ))}
        </div>
        <p className="mt-8 rounded-2xl bg-lavender px-6 py-4 text-[1.05rem] text-ink">
          Design scope: Hand gestures are the primary interaction. Object recognition is a proposed learning activity, not yet demonstrated by the current gameplay screens.
        </p>
      </section>

      <section className="mt-20">
        <SectionHead eyebrow="PHASE 1 • SCENARIO" title="User Scenario: Omar's Math Adventure" sub="Omar, age 8 • At home with a laptop and webcam • Goal: complete five mathematics questions" />
        <ol className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
          {SCENARIO.map((s, i) => (
            <li key={s.title} className="flex flex-col rounded-[1.75rem] bg-white p-6">
              <span className="grid h-12 w-12 place-items-center rounded-full bg-brand text-[1.3rem] font-bold text-white">{i + 1}</span>
              <h3 className="mt-4 text-[1.5rem] font-bold text-ink">{s.title}</h3>
              <p className="mt-2 flex-1 text-[1.1rem] leading-relaxed text-muted">{s.text}</p>
              <p className="mt-4 rounded-xl bg-lavender px-4 py-2 text-[0.95rem] font-semibold text-brand">{s.tag}</p>
            </li>
          ))}
        </ol>
        <p className="mt-6 text-[1.05rem] font-bold text-brand">
          Primary interaction throughout: camera → hand tracking → hover target → hold progress → selection → feedback.
        </p>
      </section>

      {/* Return is reachable at the end too, so nobody has to scroll all the way back up. */}
      <div className="mt-14 flex justify-center">
        <DwellButton onSelect={() => navigate('/')} adultClick className="min-h-[4.5rem] rounded-[1.5rem] bg-brand px-10 text-[1.5rem] font-bold text-white">
          ⌂ Back to Home
        </DwellButton>
      </div>
    </main>
  );
}
