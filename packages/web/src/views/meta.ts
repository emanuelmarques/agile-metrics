/** Menu entries: the chart name, and the question it answers. */
export const META = {
  dashboard: { title: 'Dashboard', subtitle: 'How are we doing?' },
  people: { title: 'People', subtitle: 'What is each person working on?' },
  'aging-wip': { title: 'Aging WIP', subtitle: 'What is at risk right now?' },
  'work-item-age': { title: 'Work Item Age', subtitle: 'Is work in progress getting older?' },
  'cycle-time-scatterplot': { title: 'Cycle Time Scatterplot', subtitle: 'How long does an item take?' },
  'cycle-time-histogram': { title: 'Cycle Time Histogram', subtitle: 'Which durations are most common?' },
  'process-behaviour': { title: 'Process Behaviour', subtitle: 'Is the process stable?' },
  'flow-efficiency': { title: 'Flow Efficiency', subtitle: 'How much of the time is waiting?' },
  'heat-map': { title: 'Heat Map', subtitle: 'Where does the time go?' },
  throughput: { title: 'Throughput', subtitle: 'How much do we deliver?' },
  'throughput-histogram': { title: 'Throughput Histogram', subtitle: 'How much can we deliver per day?' },
  wip: { title: 'WIP', subtitle: 'How much are we working on at once?' },
  cfd: { title: 'Cumulative Flow Diagram', subtitle: 'Where is work piling up?' },
  'how-many': { title: 'Monte Carlo: How Many', subtitle: 'How many items by a date?' },
  when: { title: 'Monte Carlo: When', subtitle: 'When will it be ready?' },
  data: { title: 'Data', subtitle: 'What is behind the numbers?' },
} as const;

export type ViewId = keyof typeof META;
