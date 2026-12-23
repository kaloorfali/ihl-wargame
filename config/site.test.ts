import { describe, expect, it } from 'vitest';
import { parseContacts } from './site';

describe('parseContacts', () => {
    it('reads labels and addresses', () => {
        expect(parseContacts('Course office: office@example.org, Support: help@example.org')).toEqual([
            { label: 'Course office', email: 'office@example.org' },
            { label: 'Support', email: 'help@example.org' },
        ]);
    });

    it('gives no contacts when nothing usable is configured', () => {
        expect(parseContacts(undefined)).toEqual([]);
        expect(parseContacts('office@example.org, Support: nobody')).toEqual([]);
    });
});
