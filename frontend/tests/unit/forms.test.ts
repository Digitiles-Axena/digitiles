import { describe, expect, it } from 'vitest';
import { loginSchema, quotationBuilderSchema, registrationSchema, rfqSchema } from '@/contracts/forms';

const err = (
  r: { success: boolean; error?: { issues: { path: (string | number)[]; message: string }[] } },
  path: string,
) => r.error?.issues.find((i) => i.path.join('.') === path)?.message;

describe('form schemas', () => {
  it('accepts email or Bangladeshi mobile as identifier', () => {
    expect(loginSchema.safeParse({ identifier: 'a@b.co', password: 'x' }).success).toBe(true);
    expect(loginSchema.safeParse({ identifier: '01711-000001', password: 'x' }).success).toBe(true);
    expect(loginSchema.safeParse({ identifier: '+8801711000001', password: 'x' }).success).toBe(true);
    expect(err(loginSchema.safeParse({ identifier: '12345', password: 'x' }), 'identifier')).toBe(
      'validation.identifier',
    );
  });
  it('requires matching passwords, terms and a subtype for business roles', () => {
    const base = {
      role: 'partner',
      name: 'Kamal',
      identifier: 'k@x.co',
      password: 'longenough',
      confirmPassword: 'different',
      district: 'dhaka',
      acceptTerms: false,
    };
    expect(err(registrationSchema.safeParse(base), 'acceptTerms')).toBe('validation.acceptTerms');
    expect(
      err(registrationSchema.safeParse({ ...base, acceptTerms: true, subtype: 'dealer' }), 'confirmPassword'),
    ).toBe('validation.passwordMatch');
    const ok = registrationSchema.safeParse({
      ...base,
      confirmPassword: 'longenough',
      acceptTerms: true,
      subtype: 'dealer',
    });
    expect(ok.success).toBe(true);
    expect(
      err(
        registrationSchema.safeParse({ ...base, confirmPassword: 'longenough', acceptTerms: true }),
        'subtype',
      ),
    ).toBe('validation.required');
  });
  it('rejects past dates and non-positive quantities in RFQs', () => {
    const r = rfqSchema.safeParse({
      categoryId: 'c-floor',
      title: 'Floor',
      quantity: 0,
      unit: 'box',
      district: 'dhaka',
      area: 'Mirpur',
      neededBy: '2000-01-01',
    });
    expect(err(r, 'quantity')).toBe('validation.positive');
    expect(err(r, 'neededBy')).toBe('validation.futureDate');
  });
  it('validates the quotation lead-time range', () => {
    const r = quotationBuilderSchema.safeParse({
      variantId: 'v',
      boxes: 10,
      unitPrice: 165,
      deliveryCharge: 0,
      discount: 0,
      leadMin: 5,
      leadMax: 3,
      validityDays: 7,
      warranty: 'none',
      payment: 'cod',
    });
    expect(err(r, 'leadMax')).toBe('validation.leadRange');
  });
});
