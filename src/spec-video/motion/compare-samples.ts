import type {CompareVisual} from './types';

/** Additional fixtures for visual QA; the default 3-3 sample stays unchanged. */
export const COMPARE_SAMPLES: Record<string, CompareVisual> = {
  single: {kind: 'compare', headline: 'Choose your pace',
    left: {label: 'Coffee', items: ['A quick boost']}, right: {label: 'Tea', items: ['A gentler start']}},
  uneven: {kind: 'compare', headline: 'Two ways to start the day',
    left: {label: 'Coffee', items: ['More caffeine', 'Fast preparation']},
    right: {label: 'Tea', items: ['Less caffeine', 'A slower ritual', 'Many varieties', 'Hot or cold', 'A lighter taste']}},
  long: {kind: 'compare', headline: 'Compare the details before choosing your daily routine',
    left: {label: 'A concentrated morning coffee', items: [
      'A stronger drink that can help you feel alert early in the morning',
      'Consider the serving size and your own sensitivity to caffeine',
    ]},
    right: {label: 'A carefully brewed cup of tea', items: [
      'A gentler option with a wide range of flavours and brewing methods',
      'Take time to choose a variety that suits your daily routine',
      'Adjust the brewing time to control the strength of each serving',
      'Try an unsweetened version to appreciate the natural flavour',
      'Remember that the caffeine content varies between different teas',
    ]}},
  empty: {kind: 'compare', headline: 'Waiting for comparison details', left: {label: 'Option A', items: []}, right: {label: 'Option B', items: []}},
};
