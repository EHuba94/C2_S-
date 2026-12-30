import type {
  ReceivedSignal,
  ResearcherCommand,
  ResearcherMessage,
  RunStatus,
  ScenarioListItem,
} from '@c2/core';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { connect, type Connection } from '../connect';
import '../theme.css';

type State = Extract<ResearcherMessage, { type: 'state' }>;

const STATUS_TEXT: Record<RunStatus, string> = {
  ready: 'Ready to start',
  running: 'Running',
  paused: 'Paused',
  ended: 'Ended',
};

const formatTime = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

/** Says what a signal did, so that a wrong name or a silent model is noticed early. */
function describeSignal(received: ReceivedSignal, used: string[]): string {
  const { signal, source, time, run, started, ended } = received;
  const effect = [
    ...started.map((name) => `started ${name}`),
    ...ended.map((name) => `ended ${name}`),
  ].join(', ');
  const reason = !used.includes(signal)
    ? 'not used by this scenario'
    : run !== 'running'
      ? 'no effect, because the run was not running'
      : 'changed nothing';
  const from = source ? ` from ${source}` : '';
  return `${signal}${from} at ${new Date(time).toLocaleTimeString('en-GB')}: ${effect || reason}`;
}

const csvUrl = (outputId: string) => `/api/runs/${encodeURIComponent(outputId)}/timeseries.csv`;

function Researcher() {
  const connection = useRef<Connection>(null);
  const [connected, setConnected] = useState(false);
  const [state, setState] = useState<State>();
  const [problem, setProblem] = useState('');
  const [scenarios, setScenarios] = useState<ScenarioListItem[]>([]);

  useEffect(() => {
    const opened = connect<ResearcherMessage>(
      '/ws/researcher',
      (message) => {
        if (message.type === 'problem') return setProblem(message.message);
        setState(message);
      },
      (isConnected) => {
        setConnected(isConnected);
        if (!isConnected) return;
        fetch('/api/scenarios')
          .then((response) => response.json())
          .then(setScenarios, (error: Error) => setProblem(error.message));
      },
    );
    connection.current = opened;
    return () => opened.close();
  }, []);

  const send = (command: ResearcherCommand) => {
    setProblem('');
    connection.current?.send(command);
  };
  const load = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    send({
      type: 'load',
      file: String(form.get('file')),
      participantCode: String(form.get('participantCode')),
    });
  };

  if (!connected || !state) {
    return <main className="researcher">Connecting to the simulation server…</main>;
  }
  const { run, participantConnected, lastSignal } = state;
  const inProgress = run?.status === 'running' || run?.status === 'paused';
  const invalid = scenarios.filter(({ problems }) => problems.length > 0);

  return (
    <main className="researcher">
      <h1>Researcher</h1>
      {!inProgress && (
        <form onSubmit={load}>
          <label>
            Scenario
            <select name="file" required>
              {scenarios
                .filter(({ problems }) => problems.length === 0)
                .map(({ file, name }) => (
                  <option key={file} value={file}>
                    {name} ({file})
                  </option>
                ))}
            </select>
          </label>
          <label>
            Participant code (optional)
            <input
              name="participantCode"
              maxLength={20}
              pattern="[A-Za-z0-9_\-]*"
              title="Letters, digits, dashes and underscores"
              autoComplete="off"
            />
          </label>
          <div className="controls">
            <button type="submit">Load scenario</button>
            <button
              type="button"
              disabled={scenarios.length === invalid.length}
              onClick={(event) => {
                const file = String(new FormData(event.currentTarget.form!).get('file'));
                location.href = `/editor?file=${encodeURIComponent(file)}`;
              }}
            >
              Edit scenario
            </button>
            <a className="button" href="/editor">
              New scenario
            </a>
          </div>
          {invalid.map(({ file, problems }) => (
            <details key={file}>
              <summary>{file} cannot be used</summary>
              <pre>{problems.join('\n')}</pre>
            </details>
          ))}
        </form>
      )}
      {problem && (
        <p role="alert" className="problem">
          {problem}
        </p>
      )}
      {run && (
        <section>
          <h2>{run.scenarioName}</h2>
          <dl>
            <dt>Status</dt>
            <dd role="status">{STATUS_TEXT[run.status]}</dd>
            <dt>Time</dt>
            <dd>
              {formatTime(run.seconds)} of {formatTime(run.durationSeconds)}
            </dd>
            <dt>Participant</dt>
            <dd>{run.participantCode || 'No code'}</dd>
            <dt>Participant window</dt>
            <dd className={participantConnected ? '' : 'problem'}>
              {participantConnected ? 'Connected' : 'Not connected'}
            </dd>
            <dt>Interventions</dt>
            <dd>{run.activeInterventions.join(', ') || 'None active'}</dd>
            {run.usedSignals.length > 0 && (
              <>
                <dt>Waits for signals</dt>
                <dd>{run.usedSignals.join(', ')}</dd>
              </>
            )}
            <dt>Last signal</dt>
            <dd>{lastSignal ? describeSignal(lastSignal, run.usedSignals) : 'None received'}</dd>
          </dl>
          {run.saveProblem && (
            <p role="alert" className="problem">
              Results are not being saved to disk: {run.saveProblem}. You can still export the CSV
              at the end.
            </p>
          )}
          {run.status !== 'ended' && (
            <div className="controls">
              <button
                disabled={run.status === 'running' || !participantConnected}
                onClick={() => send({ type: 'start' })}
              >
                {run.status === 'paused' ? 'Resume' : 'Start'}
              </button>
              <button disabled={run.status !== 'running'} onClick={() => send({ type: 'pause' })}>
                Pause
              </button>
              <button disabled={!inProgress} onClick={() => send({ type: 'stop' })}>
                Stop
              </button>
            </div>
          )}
          {!participantConnected && run.status !== 'ended' && (
            <p>
              <a href="/participant" target="_blank">
                Open the participant window
              </a>{' '}
              to continue.
            </p>
          )}
          {run.status === 'ended' && run.outputId && (
            <>
              <div className="controls">
                <a className="button" href={csvUrl(run.outputId)} download>
                  Export CSV
                </a>
              </div>
              <p>
                All results are also kept in <code>data/runs/{run.outputId}</code>.
              </p>
            </>
          )}
        </section>
      )}
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<Researcher />);
