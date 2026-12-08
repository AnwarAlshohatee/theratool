// The toolkit lists every activity here. Add an entry (and its routes) to offer a new one.
// image.src is a path prefix: public/images holds <src>-480.webp and <src>-960.webp.
const { exercise } = require('./breathing');
const reframe = require('./reframe');

const activities = [
  {
    slug: exercise.slug,
    kind: 'breathing',
    title: exercise.title,
    icon: 'wind',
    description: 'Follow a paced breathing guide with a short check-in before and after.',
    purpose: 'Slow your breathing to help your body settle and ease tension.',
    duration: 'About 5 minutes',
    url: '/toolkit/' + exercise.slug,
    image: { src: '/images/illustration-breathing', alt: 'Illustration of a person sitting cross-legged with eyes closed, surrounded by leaves', position: 'center 40%' }
  },
  {
    slug: reframe.slug,
    kind: 'reframe',
    title: reframe.title,
    icon: 'brain',
    description: 'Work through a difficult thought, look at the evidence, and write a more balanced one.',
    purpose: 'Notice unhelpful thinking patterns and find a fairer perspective.',
    duration: '3–5 minutes',
    url: '/toolkit/' + reframe.slug,
    image: { src: '/images/illustration-reframing', alt: 'Illustration of a person resting their head on one hand beneath a cloud of tangled lines', position: 'center 20%' }
  }
];

const byKind = Object.fromEntries(activities.map((activity) => [activity.kind, activity]));

module.exports = { activities, byKind };
