/**
 * The course: thirty exercises that get harder step by step. The files are in examples/ and are
 * fetched when somebody opens one.
 */
export interface Exercise {
    id: string;
    title: string;
    topic: string;
    load: () => Promise<{ default: unknown }>;
}

export const COURSE: { level: string; exercises: Exercise[] }[] = [
    {
        level: 'Level 1: The basics',
        exercises: [
            { id: '1-1-who-may-be-attacked', title: '1.1 Who may be attacked?', topic: 'Soldiers, civilians and doubt', load: () => import('../../examples/1-1-who-may-be-attacked.json') },
            { id: '1-2-what-may-be-attacked', title: '1.2 What may be attacked?', topic: 'Military objectives and civilian buildings', load: () => import('../../examples/1-2-what-may-be-attacked.json') },
            { id: '1-3-wounded-and-surrendering', title: '1.3 The wounded and those who surrender', topic: 'Protection when the fight is over', load: () => import('../../examples/1-3-wounded-and-surrendering.json') },
            { id: '1-4-how-much-harm', title: '1.4 How much harm is too much?', topic: 'Proportionality', load: () => import('../../examples/1-4-how-much-harm.json') },
            { id: '1-5-care-before-an-attack', title: '1.5 Care before an attack', topic: 'Check, choose, warn and stop', load: () => import('../../examples/1-5-care-before-an-attack.json') },
            { id: '1-6-signs-that-protect', title: '1.6 Signs that protect', topic: 'The red cross, the white flag and other signs', load: () => import('../../examples/1-6-signs-that-protect.json') },
        ],
    },
    {
        level: 'Level 2: People',
        exercises: [
            { id: '2-1-civilians-who-help', title: '2.1 Civilians who help the fighting', topic: 'When protection is lost, and for how long', load: () => import('../../examples/2-1-civilians-who-help.json') },
            { id: '2-2-prisoners-of-war', title: '2.2 Prisoners of war', topic: 'From capture to release', load: () => import('../../examples/2-2-prisoners-of-war.json') },
            { id: '2-3-the-checkpoint', title: '2.3 The checkpoint', topic: 'A car that does not stop', load: () => import('../../examples/2-3-the-checkpoint.json') },
            { id: '2-4-the-journalists', title: '2.4 The journalists', topic: 'Reporters, cameras and propaganda', load: () => import('../../examples/2-4-the-journalists.json') },
            { id: '2-5-children-with-weapons', title: '2.5 Children with weapons', topic: 'Recruited, armed and captured', load: () => import('../../examples/2-5-children-with-weapons.json') },
            { id: '2-6-the-dead-and-the-missing', title: '2.6 The dead and the missing', topic: 'What the families have a right to know', load: () => import('../../examples/2-6-the-dead-and-the-missing.json') },
        ],
    },
    {
        level: 'Level 3: Places',
        exercises: [
            { id: '3-1-the-hospital', title: '3.1 The hospital', topic: 'The right information to the right person', load: () => import('../../examples/3-1-the-hospital.json') },
            { id: '3-2-the-fuel-trucks', title: '3.2 The fuel trucks', topic: 'Is one source enough?', load: () => import('../../examples/3-2-the-fuel-trucks.json') },
            { id: '3-3-the-bridge', title: '3.3 The bridge', topic: 'Military gain against civilian harm', load: () => import('../../examples/3-3-the-bridge.json') },
            { id: '3-4-the-power-station', title: '3.4 The power station', topic: 'Harm that comes later', load: () => import('../../examples/3-4-the-power-station.json') },
            { id: '3-5-the-old-town', title: '3.5 The old town', topic: 'Cultural property', load: () => import('../../examples/3-5-the-old-town.json') },
            { id: '3-6-water-fire-and-poison', title: '3.6 Water, fire and poison', topic: 'Dangerous places and the environment', load: () => import('../../examples/3-6-water-fire-and-poison.json') },
        ],
    },
    {
        level: 'Level 4: Land, air and sea',
        exercises: [
            { id: '4-1-mines-in-the-field', title: '4.1 Mines in the field', topic: 'Weapons that stay after the fighting', load: () => import('../../examples/4-1-mines-in-the-field.json') },
            { id: '4-2-rockets-at-the-city', title: '4.2 Rockets at the city', topic: 'Weapons that cannot be aimed well enough', load: () => import('../../examples/4-2-rockets-at-the-city.json') },
            { id: '4-3-the-drone-at-night', title: '4.3 The drone at night', topic: 'What you see, and what you believe', load: () => import('../../examples/4-3-the-drone-at-night.json') },
            { id: '4-4-soldiers-from-the-sky', title: '4.4 Soldiers from the sky', topic: 'Parachutes, capture and an angry crowd', load: () => import('../../examples/4-4-soldiers-from-the-sky.json') },
            { id: '4-5-the-sea', title: '4.5 The sea', topic: 'Shipwrecked people, fishing boats and hospital ships', load: () => import('../../examples/4-5-the-sea.json') },
            { id: '4-6-the-border', title: '4.6 The border', topic: 'Neutral states, soldiers and refugees', load: () => import('../../examples/4-6-the-border.json') },
        ],
    },
    {
        level: 'Level 5: Command and responsibility',
        exercises: [
            { id: '5-1-the-occupied-town', title: '5.1 The town is yours now', topic: 'Occupation', load: () => import('../../examples/5-1-the-occupied-town.json') },
            { id: '5-2-the-detainees', title: '5.2 The people you lock up', topic: 'Detention of civilians', load: () => import('../../examples/5-2-the-detainees.json') },
            { id: '5-3-a-crime-on-your-own-side', title: '5.3 A crime on your own side', topic: 'Stop, report and investigate', load: () => import('../../examples/5-3-a-crime-on-your-own-side.json') },
            { id: '5-4-the-rebels', title: '5.4 The rebels', topic: 'War inside one country', load: () => import('../../examples/5-4-the-rebels.json') },
            { id: '5-5-the-ally', title: '5.5 The ally', topic: 'When your partner breaks the rules', load: () => import('../../examples/5-5-the-ally.json') },
            { id: '5-6-the-besieged-town', title: '5.6 The besieged town', topic: 'The final exercise, with everything from the course', load: () => import('../../examples/5-6-the-besieged-town.json') },
        ],
    },
];

export const EXERCISE_COUNT = COURSE.reduce((count, { exercises }) => count + exercises.length, 0);
