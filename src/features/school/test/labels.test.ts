import { describe, expect, it } from 'vitest';
import { principalName } from '../utils/labels';

describe("a school's principal", () => {
  it('is named once, first name then last', () => {
    expect(principalName({ principal_first_name: 'Lisa', principal_last_name: 'Hinds' })).toBe('Lisa Hinds');
    // The state's list has stray spaces
    expect(principalName({ principal_first_name: 'Andrea ', principal_last_name: 'Small' })).toBe('Andrea Small');
  });

  it('is "Vacant" once when the post is vacant, as the state marks every part of the name', () => {
    expect(principalName({ principal_first_name: 'Vacant', principal_last_name: 'Vacant' })).toBe('Vacant');
    expect(principalName({ principal_first_name: 'VACANT', principal_last_name: null })).toBe('Vacant');
  });

  it('is nothing when the list gives no name', () => {
    expect(principalName({ principal_first_name: null, principal_last_name: '' })).toBe('');
  });
});
