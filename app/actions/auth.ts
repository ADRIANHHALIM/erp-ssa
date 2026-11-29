'use server';

import prisma from '@/lib/prisma';
import bcrypt from 'bcryptjs';

export async function registerUser(formData: FormData) {
  const firstName = (formData.get('firstName') as string)?.trim();
  const lastName = (formData.get('lastName') as string)?.trim();
  const companyName = (formData.get('companyName') as string)?.trim();
  const email = (formData.get('email') as string)?.trim().toLowerCase();
  const password = formData.get('password') as string;

  if (!firstName || !lastName || !companyName || !email || !password) {
    return { error: 'All fields are required.' };
  }

  try {
    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      return { error: 'An account with this email already exists.' };
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const orgCode = companyName
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 24);

    const org = await prisma.organization.upsert({
      where: { code: orgCode || 'PT-SSA' },
      update: {},
      create: {
        code: orgCode || 'PT-SSA',
        name: companyName,
      },
    });

    await prisma.user.create({
      data: {
        organizationId: org.id,
        email,
        passwordHash,
        fullName: `${firstName} ${lastName}`,
        role: 'WORKER',
      },
    });

    return { success: true };
  } catch (error) {
    console.error('Registration error:', error);
    return { error: 'Failed to create account. Please try again.' };
  }
}
