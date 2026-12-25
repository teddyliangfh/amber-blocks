import { Component, act } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';

import { ErrorBoundary } from '../app/_layout';
import { AppRecovery } from './AppRecovery';

jest.mock('../web-shell/global.css', () => ({}));
const mockStartOver = jest.fn((_retry: () => void) => Promise.resolve());
jest.mock('../web-shell/start-over', () => ({ startOver: (retry: () => void) => mockStartOver(retry) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  mockStartOver.mockClear();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});
const byId = (id: string) => container.querySelector<HTMLElement>(`[data-testid="${id}"]`);

// What expo-router wraps a route in: the boundary stands in for all of it.
class Try extends Component<{ readonly children: ReactNode }, { readonly error: Error | null }> {
  state = { error: null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    return this.state.error === null ? this.props.children : <ErrorBoundary error={this.state.error} retry={() => Promise.resolve(this.setState({ error: null }))} />;
  }
}

test('something breaks outside a stop: Amber and one big button in both languages, with no progress store or safe area around it', () => {
  const quiet = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  try {
    let broken = true;
    const Page = () => {
      if (broken) {
        throw new Error('gone');
      }
      return <div data-testid="page" />;
    };
    act(() =>
      root.render(
        <Try>
          <Page />
        </Try>,
      ),
    );
    expect(byId('app-recovery')).not.toBeNull();
    expect(byId('app-restart')!.textContent).toContain('重来');
    expect(byId('app-restart')!.textContent).toContain('Start again');
    // The button starts over; what it is handed draws the game again in place.
    act(() => byId('app-restart')!.click());
    expect(mockStartOver).toHaveBeenCalledTimes(1);
    broken = false;
    act(() => mockStartOver.mock.calls[0]![0]());
    expect(byId('app-recovery')).toBeNull();
    expect(byId('page')).not.toBeNull();
  } finally {
    quiet.mockRestore();
  }
});

test('taps while it is still finding out are one tap; afterwards it can be pressed again', async () => {
  let done = () => undefined as void;
  mockStartOver.mockImplementationOnce(() => new Promise<void>((r) => (done = r)));
  act(() => root.render(<AppRecovery retry={jest.fn()} />));
  for (let i = 0; i < 4; i += 1) {
    act(() => byId('app-restart')!.click());
  }
  expect(mockStartOver).toHaveBeenCalledTimes(1);
  await act(async () => done());
  act(() => byId('app-restart')!.click());
  expect(mockStartOver).toHaveBeenCalledTimes(2);
});
