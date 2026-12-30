import {
  AIRCRAFT_TYPES,
  FIELD_NAMES,
  matches,
  type AircraftType,
  type FieldName,
  type Rule,
  type Scenario,
} from '@c2/core';
import { FIELD_TITLES, FIELD_UNITS } from '../fieldTitles';
import { Field, NumberField, OptionalNumberField, TextField, Toggle } from './inputs';

type Condition = Rule['match'][number];

const newRule = (rules: readonly Rule[]): Rule => {
  const names = new Set(rules.map(({ name }) => name));
  let number = rules.length + 1;
  while (names.has(`INTERVENTION_${number}`)) number++;
  return {
    name: `INTERVENTION_${number}`,
    match: [],
    trigger: { on: 'time', atSecond: 60 },
    revert: { on: 'duration', seconds: 30 },
    effect: { kind: 'color', color: '#ffb000' },
  };
};

const newCondition = (field: FieldName): Condition => {
  switch (field) {
    case 'type':
      return { field, isOneOf: [...AIRCRAFT_TYPES] };
    case 'speed':
    case 'altitude':
    case 'targetAltitude':
      return { field, min: 0 };
    case 'callsign':
    case 'destination':
    case 'eta':
      return { field, contains: '' };
  }
};

const summary = ({ trigger, effect }: Rule) =>
  `${effect.kind}, ${trigger.on === 'time' ? `at ${Number.isNaN(trigger.atSecond) ? '?' : trigger.atSecond} s` : `on ${trigger.signal}`}`;

/** Lists the intervention rules in order of priority and edits the chosen one. */
export function RulesPanel({
  scenario,
  change,
  index,
  setIndex,
}: {
  scenario: Scenario;
  change: (edit: (scenario: Scenario) => Scenario) => void;
  index: number | null;
  setIndex: (index: number | null) => void;
}) {
  const { rules } = scenario;
  const selected = rules[index ?? -1];
  const setRules = (edit: (rules: Rule[]) => Rule[]) =>
    change((current) => ({ ...current, rules: edit(current.rules) }));
  const move = (by: 1 | -1) => {
    setRules((current) => current.toSpliced(index!, 1).toSpliced(index! + by, 0, current[index!]!));
    setIndex(index! + by);
  };

  return (
    <>
      <div className="controls">
        <button
          onClick={() => {
            setRules((current) => [...current, newRule(current)]);
            setIndex(rules.length);
          }}
        >
          Add intervention
        </button>
        <button disabled={!selected || index === 0} onClick={() => move(-1)}>
          Move up
        </button>
        <button disabled={!selected || index === rules.length - 1} onClick={() => move(1)}>
          Move down
        </button>
        <button
          disabled={!selected}
          onClick={() => {
            setRules((current) => current.toSpliced(index!, 1));
            setIndex(null);
          }}
        >
          Delete
        </button>
      </div>
      <p className="hint">
        Several interventions can be active together. If two of them set a color, the one higher in
        this list wins. A hidden aircraft stays hidden.
      </p>
      <ul className="items" aria-label="Interventions">
        {rules.map((rule, i) => (
          <li key={i}>
            <button aria-pressed={i === index} onClick={() => setIndex(i)}>
              {rule.name || 'No name'}
              <small>{summary(rule)}</small>
            </button>
          </li>
        ))}
      </ul>
      {selected && (
        <RuleForm
          key={index}
          rule={selected}
          scenario={scenario}
          update={(changes) =>
            setRules((current) =>
              current.map((rule, i) => (i === index ? { ...rule, ...changes } : rule)),
            )
          }
        />
      )}
    </>
  );
}

function RuleForm({
  rule,
  scenario,
  update,
}: {
  rule: Rule;
  scenario: Scenario;
  update: (changes: Partial<Rule>) => void;
}) {
  const { name, match, trigger, revert, effect } = rule;
  const affected = scenario.aircraft.filter(({ fields }) => matches(rule, fields));
  const setCondition = (index: number, condition: Condition) =>
    update({ match: match.with(index, condition) });

  return (
    <section>
      <TextField
        label="Intervention name, as written in the CSV"
        value={name}
        onChange={(text) => update({ name: text.toUpperCase().replace(/[^A-Z0-9_]/g, '_') })}
      />

      <h3>Which aircraft</h3>
      {match.length === 0 && <p className="hint">All aircraft. Add a condition to narrow it.</p>}
      {match.map((condition, index) => (
        <div key={index} className="condition" role="group" aria-label={`Condition ${index + 1}`}>
          <div>
            <Field label="Field">
              <select
                value={condition.field}
                onChange={(event) =>
                  setCondition(index, newCondition(event.target.value as FieldName))
                }
              >
                {FIELD_NAMES.map((field) => (
                  <option key={field} value={field}>
                    {FIELD_TITLES[field]}
                  </option>
                ))}
              </select>
            </Field>
            <ConditionValue
              key={condition.field}
              condition={condition}
              onChange={(changed) => setCondition(index, changed)}
            />
          </div>
          <button
            title="Remove this condition"
            aria-label={`Remove condition ${index + 1}`}
            onClick={() => update({ match: match.toSpliced(index, 1) })}
          >
            ×
          </button>
        </div>
      ))}
      <div className="controls">
        <button onClick={() => update({ match: [...match, newCondition('type')] })}>
          Add condition
        </button>
      </div>
      <p className="hint" aria-label="Affected aircraft">
        {match.length > 1 && 'An aircraft must meet every condition. '}
        Applies to {affected.length} of {scenario.aircraft.length} aircraft with their starting
        values{affected.length > 0 && `: ${affected.map((a) => a.fields.callsign).join(', ')}`}. The
        map shows them{effect.kind === 'hide' ? ' in gray' : ''}. Edits by the participant can
        change this during a run.
      </p>

      <h3>What happens</h3>
      <div className="grid">
        <Field label="Effect">
          <select
            value={effect.kind}
            onChange={(event) =>
              update({
                effect:
                  event.target.value === 'hide'
                    ? { kind: 'hide' }
                    : { kind: 'color', color: '#ffb000' },
              })
            }
          >
            <option value="hide">Hide the aircraft</option>
            <option value="color">Change their color</option>
          </select>
        </Field>
        {effect.kind === 'color' && (
          <Field label="Color">
            <input
              type="color"
              value={effect.color}
              onChange={(event) => update({ effect: { kind: 'color', color: event.target.value } })}
            />
          </Field>
        )}
      </div>

      <h3>When</h3>
      <div className="grid">
        <Field label="Starts">
          <select
            value={trigger.on}
            onChange={(event) =>
              update({
                trigger:
                  event.target.value === 'time'
                    ? { on: 'time', atSecond: 60 }
                    : { on: 'signal', signal: 'HIGH_LOAD' },
              })
            }
          >
            <option value="time">At a set time</option>
            <option value="signal">On a signal</option>
          </select>
        </Field>
        {trigger.on === 'time' ? (
          <NumberField
            label="Start time (seconds)"
            value={trigger.atSecond}
            onChange={(atSecond) => update({ trigger: { on: 'time', atSecond } })}
          />
        ) : (
          <TextField
            label="Start signal"
            value={trigger.signal}
            onChange={(signal) => update({ trigger: { on: 'signal', signal } })}
          />
        )}
        <Field label="Ends">
          <select
            value={revert.on}
            onChange={(event) =>
              update({
                revert:
                  event.target.value === 'duration'
                    ? { on: 'duration', seconds: 30 }
                    : { on: 'signal', signal: 'NORMAL_LOAD' },
              })
            }
          >
            <option value="duration">After a set time</option>
            <option value="signal">On a signal</option>
          </select>
        </Field>
        {revert.on === 'duration' ? (
          <NumberField
            label="Lasts (seconds)"
            value={revert.seconds}
            onChange={(seconds) => update({ revert: { on: 'duration', seconds } })}
          />
        ) : (
          <TextField
            label="End signal"
            value={revert.signal}
            onChange={(signal) => update({ revert: { on: 'signal', signal } })}
          />
        )}
      </div>
      {(trigger.on === 'signal' || revert.on === 'signal') && (
        <p className="hint">
          Signal names must match what your workload model sends, including capital letters.
        </p>
      )}
    </section>
  );
}

function ConditionValue({
  condition,
  onChange,
}: {
  condition: Condition;
  onChange: (condition: Condition) => void;
}) {
  switch (condition.field) {
    case 'type': {
      const { field, isOneOf } = condition;
      const set = (type: AircraftType, checked: boolean) =>
        onChange({
          field,
          isOneOf: AIRCRAFT_TYPES.filter((item) =>
            item === type ? checked : isOneOf.includes(item),
          ),
        });
      return AIRCRAFT_TYPES.map((type) => (
        <Toggle
          key={type}
          label={type}
          checked={isOneOf.includes(type)}
          onChange={(checked) => set(type, checked)}
        />
      ));
    }
    case 'speed':
    case 'altitude':
    case 'targetAltitude': {
      const unit = FIELD_UNITS[condition.field];
      return (
        <div className="grid">
          <OptionalNumberField
            label={`From (${unit})`}
            value={condition.min ?? null}
            onChange={(min) => onChange({ ...condition, min: min ?? undefined })}
          />
          <OptionalNumberField
            label={`To (${unit})`}
            value={condition.max ?? null}
            onChange={(max) => onChange({ ...condition, max: max ?? undefined })}
          />
        </div>
      );
    }
    case 'callsign':
    case 'destination':
    case 'eta':
      return (
        <TextField
          label="Contains"
          value={condition.contains}
          onChange={(contains) => onChange({ ...condition, contains })}
        />
      );
  }
}
