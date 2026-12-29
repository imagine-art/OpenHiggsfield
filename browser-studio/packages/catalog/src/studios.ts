import type { AppInput, Beat, StudioData } from './types.ts';
const text = (id: string, label: string, initial: string): AppInput => ({ id, label, type: 'text', initial });
const pick = (id: string, label: string, options: string[]): AppInput => ({ id, label, type: 'choice', options, initial: options[0]! });
const b = (title: string, seconds: number, framing: Beat['framing'], move: string, action: string): Beat => ({ title, seconds, framing, move, action });

export const STUDIOS: StudioData[] = [
  {
    id: 'anime', name: 'Anime Studio', title: ['Draw the scene.', 'Let it move.'], about: 'Plan animated scenes with the same characters from the first frame to the last.', card: 'Animated scenes', group: 'Film', accent: '#ff3d8b', glow: '#6b1cff', aspect: '16:9', look: 'hand-drawn animation, clean ink lines, painted backgrounds, cel shading',
    inputs: [text('hero', 'Hero', 'Mio, a courier with a red scarf'), text('place', 'Place', 'a floating harbour city at dusk'), text('problem', 'What goes wrong?', 'the lighthouse goes dark')],
    formats: [
      { id: 'opening', name: 'Opening', about: 'Meet the hero in five shots', beats: [b('The world', 4, 'wide', 'crane-up', '{place}. Lights come on one by one.'), b('The hero', 3, 'medium', 'tracking', '{hero} runs across the rooftops.'), b('Detail', 2, 'insert', 'dolly-in', 'Hands tighten a strap. Wind pulls at the cloth.'), b('The problem', 3, 'wide', 'static', 'Suddenly {problem}.'), b('Decision', 3, 'close-up', 'dolly-in', '{hero} looks up and makes a decision.')] },
      { id: 'duel', name: 'Duel', about: 'Two fighters, one strike', beats: [b('Face to face', 4, 'wide', 'arc-left', '{hero} and a rival stand still in {place}.'), b('Eyes', 2, 'close-up', 'crash-zoom-in', 'The eyes of {hero} narrow.'), b('The strike', 2, 'medium', 'whip-pan', 'Both move at once. Speed lines, one flash.'), b('After', 4, 'wide', 'static', 'Silence. Leaves fall. One of them kneels.')] },
      { id: 'quiet', name: 'Quiet moment', about: 'Nothing happens, beautifully', beats: [b('Rain', 4, 'wide', 'static', 'Rain over {place}.'), b('Window', 4, 'medium', 'dolly-in', '{hero} watches the rain and thinks about how {problem}.'), b('Cup', 3, 'insert', 'static', 'Steam rises from a cup.')] },
    ],
  },
  {
    id: 'short-drama', name: 'Short Drama', title: ['Ninety seconds.', 'One big secret.'], about: 'Vertical episodes with a hook, a turn and a reason to watch the next one.', card: 'Vertical episodes', group: 'Film', accent: '#ff5a3c', glow: '#8a1030', aspect: '9:16', look: 'glossy modern drama, warm practical light, shallow focus, expressive faces',
    inputs: [text('lead', 'Lead', 'Nora, a night nurse'), text('other', 'The other one', 'Adam, the patient without a name'), text('secret', 'The secret', 'he knows her childhood nickname')],
    formats: [
      { id: 'episode', name: 'First episode', about: 'Hook, scene, turn, cliffhanger', beats: [b('Hook', 3, 'close-up', 'dolly-in', '{lead} freezes. She has just heard something impossible.'), b('Earlier', 4, 'wide', 'tracking', 'One hour earlier. {lead} walks down a dim corridor.'), b('Meeting', 5, 'medium', 'static', '{lead} meets {other}. Neither looks away.'), b('The turn', 4, 'close-up', 'dolly-in', 'It comes out: {secret}.'), b('Cliffhanger', 3, 'insert', 'static', 'A phone lights up: “Do not trust him.”')] },
      { id: 'argument', name: 'Argument', about: 'Two people, one kitchen', beats: [b('Door', 3, 'medium', 'handheld', '{lead} slams the door.'), b('Accusation', 4, 'close-up', 'static', '{lead}: “How long have you known?”'), b('Answer', 4, 'close-up', 'static', '{other} looks down. “{secret}.”'), b('Silence', 4, 'wide', 'dolly-out', 'They stand at opposite ends of the room.')] },
    ],
  },
  {
    id: 'shorts', name: 'Shorts Studio', title: ['Make a short', 'vertical video.'], about: 'Choose a format or bring a script, then time the captions to your recording.', card: 'Vertical clips', group: 'Social', accent: '#d1fe17', glow: '#1f5b2a', aspect: '9:16', look: 'bright phone video, natural colour, high energy',
    inputs: [text('topic', 'About what?', 'making coffee without a machine'), text('who', 'Who is on camera?', 'a relaxed barista'), pick('tone', 'Tone', ['curious', 'funny', 'calm', 'urgent'])],
    formats: [
      { id: 'three-tips', name: 'Three tips', about: 'Hook, three quick answers', beats: [b('Hook', 2, 'close-up', 'crash-zoom-in', '{who} to camera, {tone}: “You are doing it wrong: {topic}.”'), b('One', 3, 'insert', 'overhead', 'First tip about {topic}, shown with the hands.'), b('Two', 3, 'medium', 'handheld', 'Second tip, {who} shows it.'), b('Three', 3, 'insert', 'dolly-in', 'Third tip, the surprising one.'), b('Payoff', 3, 'medium', 'static', '{who} shows the result and smiles.')] },
      { id: 'before-after', name: 'Before and after', about: 'Messy, whip, finished', beats: [b('Before', 3, 'wide', 'handheld', 'The messy start of {topic}.'), b('Work', 3, 'insert', 'hyperlapse', 'Hands at work, sped up.'), b('Turn', 1, 'medium', 'whip-pan', 'A fast pan hides the cut.'), b('After', 4, 'wide', 'dolly-in', 'The finished result. {who} steps into frame.')] },
      { id: 'day', name: 'A day in the life', about: 'Small moments, quick cuts', beats: [b('Alarm', 2, 'insert', 'static', 'An alarm rings. A hand finds it.'), b('Start', 3, 'medium', 'tracking', '{who} starts the day.'), b('Work', 4, 'insert', 'handheld', 'Close details of {topic}.'), b('Evening', 3, 'wide', 'static', '{who} sits down at last.')] },
    ],
  },
  {
    id: 'ads', name: 'Ads Studio', title: ['Make a product', 'commercial.'], about: 'Start with a brief or a product page, then add your pictures and a closing message.', card: 'Product films', group: 'Business', accent: '#ffb020', glow: '#7a3b00', aspect: '16:9', look: 'premium commercial, controlled studio light, rich contrast',
    inputs: [text('product', 'Product', 'a matte black water bottle'), text('promise', 'What does it do for people?', 'fits in a backpack pocket'), text('buyer', 'Who is it for?', 'people who hike alone')],
    formats: [
      { id: 'hero', name: 'Hero film', about: 'Slow, close and expensive', beats: [b('Tease', 2, 'insert', 'dolly-right', 'Light slides over the edge of {product}.'), b('Material', 3, 'insert', 'focus-change', 'Drops of water on {product}.'), b('Use', 4, 'wide', 'aerial-pullback', '{buyer} with {product} in a huge landscape.'), b('Proof', 3, 'medium', 'dolly-in', 'It {promise}.'), b('Final', 3, 'medium', 'arc-left', '{product} alone, centred, perfect light.')] },
      { id: 'problem', name: 'Problem and answer', about: 'Clear and quick', beats: [b('Problem', 3, 'medium', 'handheld', '{buyer} have a bad moment without {product}.'), b('Answer', 3, 'insert', 'crash-zoom-in', '{product} lands on the table.'), b('Proof', 4, 'medium', 'tracking', 'They use it. It {promise}.'), b('Call', 3, 'medium', 'static', '{product} on a plain background with room for text.')] },
      { id: 'testimonial', name: 'Testimonial', about: 'One person, honest', beats: [b('Hello', 3, 'medium', 'handheld', 'One of {buyer}, to camera: “I was not sure about this.”'), b('Why', 4, 'close-up', 'static', '“But it {promise}.”'), b('Show', 3, 'insert', 'handheld', 'They show {product} up close.')] },
    ],
  },
  {
    id: 'marketing', name: 'Marketing Studio', title: ['A whole campaign', 'from one sentence.'], about: 'Plan matching pictures and clips for every place you post.', card: 'Campaigns', group: 'Business', accent: '#ff2e92', glow: '#a3126a', aspect: '4:5', look: 'consistent campaign look, bold single colour background, clean composition',
    inputs: [text('product', 'What are you selling?', 'a weekend pottery class'), text('message', 'Main message', 'make something with your hands'), pick('mood', 'Mood', ['warm', 'bold', 'playful', 'quiet'])],
    formats: [
      { id: 'launch', name: 'Launch week', about: 'Five posts that belong together', beats: [b('Tease', 3, 'insert', 'static', 'A {mood} detail that hints at {product}.'), b('Reveal', 4, 'wide', 'dolly-out', '{product} is revealed.'), b('Why', 4, 'medium', 'dolly-in', 'A person lives the message: {message}.'), b('Proof', 3, 'medium', 'handheld', 'Real people enjoy {product}.'), b('Last call', 3, 'insert', 'static', 'A {mood} closing image with room for a date.')] },
      { id: 'season', name: 'Seasonal set', about: 'One idea, four seasons', beats: [b('Spring', 3, 'medium', 'dolly-in', '{product} in spring light.'), b('Summer', 3, 'medium', 'dolly-in', '{product} in hard summer sun.'), b('Autumn', 3, 'medium', 'dolly-in', '{product} among autumn leaves.'), b('Winter', 3, 'medium', 'dolly-in', '{product} in soft winter light.')] },
    ],
  },
  {
    id: 'musical', name: 'Music Video', title: ['Your song', 'has pictures now.'], about: 'Shots for verse, chorus and bridge, with one performer who stays the same.', card: 'Music videos', group: 'Film', accent: '#8f6bff', glow: '#2b0f8a', aspect: '16:9', look: 'music video, coloured haze, strong backlight, bold contrast',
    inputs: [text('artist', 'Performer', 'a singer in a silver coat'), text('place', 'Place', 'an empty swimming pool'), text('feeling', 'Feeling', 'missing someone and dancing anyway')],
    formats: [
      { id: 'performance', name: 'Performance', about: 'One place, rising energy', beats: [b('Intro', 4, 'wide', 'dolly-in', '{place}, empty. One light turns on.'), b('Verse', 5, 'medium', 'arc-right', '{artist} sings quietly, feeling: {feeling}.'), b('Lift', 3, 'insert', 'dolly-in', 'Fingers tap the beat on a railing.'), b('Chorus', 4, 'wide', '360-orbit', '{artist} moves with full force. Haze and light everywhere.'), b('Last note', 4, 'close-up', 'dolly-out', '{artist} stops. The light goes out.')] },
      { id: 'story', name: 'Story', about: 'A small film to a song', beats: [b('Alone', 4, 'wide', 'static', '{artist} waits at {place}.'), b('Memory', 4, 'medium', 'handheld', 'A warm memory of two people laughing.'), b('Turn', 4, 'close-up', 'dolly-in', '{artist} decides to dance: {feeling}.'), b('Release', 4, 'wide', 'crane-up', 'Everyone joins in.')] },
    ],
  },
  {
    id: 'property', name: 'Property Studio', title: ['Open the door', 'before the visit.'], about: 'Walk through a home from a handful of photos.', card: 'Home tours', group: 'Business', accent: '#5ad1ff', glow: '#0e4a6b', aspect: '16:9', look: 'bright architectural film, true colours, level camera, soft daylight',
    inputs: [text('home', 'The home', 'a top-floor flat with a green terrace'), text('best', 'Best thing about it', 'evening sun in the kitchen'), text('area', 'The area', 'a quiet street near the river')],
    formats: [{ id: 'tour', name: 'Tour', about: 'Outside, inside, best room', beats: [b('Outside', 4, 'wide', 'drone-orbit', '{home}, seen from above. {area}.'), b('Door', 3, 'medium', 'dolly-in', 'The front door opens and the camera goes in.'), b('Living', 4, 'wide', 'dolly-right', 'The living room in soft daylight.'), b('Best', 4, 'wide', 'dolly-in', '{best}.'), b('Detail', 3, 'insert', 'focus-change', 'A detail: wood, stone, a plant.'), b('Evening', 4, 'wide', 'aerial-pullback', 'Lights are on inside as the camera leaves.')] }],
  },
  {
    id: 'content-factory', name: 'Content Factory', title: ['One topic.', 'Eight openings.'], about: 'Pick an opening and make it the first scene of a new episode in your series.', card: 'Many from one', group: 'Social', accent: '#3dffb0', glow: '#07573d', aspect: '9:16', look: 'clean modern social video, natural light',
    inputs: [text('topic', 'Topic', 'repairing old bicycles'), text('who', 'Presenter', 'a mechanic with paint on her hands')],
    formats: [{ id: 'batch', name: 'Eight ideas', about: 'Eight openings about one topic', beats: [b('Myth', 4, 'close-up', 'dolly-in', '{who}: “Everybody believes this about {topic}, and it is wrong.”'), b('Fast lesson', 5, 'insert', 'overhead', 'One step of {topic}, shown from above.'), b('Mistake', 4, 'medium', 'handheld', '{who} shows the most common mistake.'), b('Tools', 4, 'insert', 'dolly-right', 'The three tools for {topic}, one after another.'), b('Story', 5, 'medium', 'static', '{who} tells how it all began.'), b('Test', 4, 'medium', 'tracking', 'A cheap and an expensive version side by side.'), b('Answer', 4, 'close-up', 'static', '{who} answers a viewer\'s question.'), b('Satisfying', 5, 'insert', 'static', 'The most satisfying moment of {topic}, no words.')] }],
  },
  {
    id: 'faceless', name: 'Faceless Studio', title: ['Tell a story', 'off camera.'], about: 'Start with a topic, article or script and turn pictures and narration into a video.', card: 'Narrated videos', group: 'Social', accent: '#b9c4ff', glow: '#1a2358', aspect: '9:16', look: 'atmospheric illustration, deep shadows, slow camera',
    inputs: [text('topic', 'Tell me about', 'the lighthouse keeper who vanished'), pick('style', 'Style', ['ink drawing', 'oil painting', 'dark photo', 'paper cut-out'])],
    formats: [
      { id: 'mystery', name: 'Mystery', about: 'A question that stays open', beats: [b('Question', 4, 'wide', 'dolly-in', '{style}: the place where it began. {topic}.'), b('Normal', 5, 'medium', 'dolly-right', 'How everything was before.'), b('Clue', 4, 'insert', 'dolly-in', 'One strange object left behind.'), b('Theory', 5, 'wide', 'arc-left', 'What some people think happened.'), b('Open end', 4, 'wide', 'dolly-out', 'The place today, empty.')] },
      { id: 'explainer', name: 'Explainer', about: 'One idea, clearly', beats: [b('Hook', 3, 'close-up', 'dolly-in', '{style}: the most surprising thing about {topic}.'), b('Cause', 5, 'wide', 'dolly-right', 'Where it comes from.'), b('How', 5, 'insert', 'overhead', 'How it works, step by step.'), b('So what', 4, 'wide', 'crane-up', 'Why it matters to you.')] },
    ],
  },
];
