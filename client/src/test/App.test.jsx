import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App.jsx';

function mockJsonResponse(body, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  });
}

const sampleSummary = {
  budget: 2000,
  remaining: 430,
  pctUsed: 79,
  dailyAllowance: 286,
  avgCalories: 533,
  status: 'on-track',
  totals: { meals: 2, cost: 1570, calories: 1050, prep: 40 },
  days: [
    { day: 'Monday', meals: 2, cost: 300, calories: 1050 },
    { day: 'Tuesday', meals: 0, cost: 0, calories: 0 },
    { day: 'Wednesday', meals: 0, cost: 0, calories: 0 },
    { day: 'Thursday', meals: 0, cost: 0, calories: 0 },
    { day: 'Friday', meals: 0, cost: 0, calories: 0 },
    { day: 'Saturday', meals: 0, cost: 0, calories: 0 },
    { day: 'Sunday', meals: 0, cost: 0, calories: 0 },
  ],
  types: [
    { type: 'Breakfast', meals: 1, cost: 120, calories: 450 },
    { type: 'Lunch', meals: 0, cost: 0, calories: 0 },
    { type: 'Dinner', meals: 1, cost: 180, calories: 600 },
    { type: 'Snack', meals: 0, cost: 0, calories: 0 },
  ],
  swaps: [],
};

describe('Student Meal & Budget Planner React UI', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('shows sign-in view with default demo accounts when unauthenticated', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(() =>
      mockJsonResponse({ ok: false, error: { code: 'unauthenticated', message: 'Sign in' } }, 401)
    );

    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument();
    });

    expect(screen.getByText('mharoonabid@example.com')).toBeInTheDocument();
    expect(screen.getByText('mhbutt@example.com')).toBeInTheDocument();
    expect(screen.getByText('admin@example.com')).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByText('mharoonabid@example.com'));
    expect(screen.getByLabelText(/email address/i)).toHaveValue('mharoonabid@example.com');
  });

  it('shows connection error state with retry button when server is unreachable', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/cannot reach the planner server/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();
  });

  it('renders student workspace without Admin tab and shows empty plan state when no meals exist', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      if (String(url).startsWith('/api/auth/me')) {
        return mockJsonResponse({
          ok: true,
          data: {
            user: {
              id: 'u1',
              email: 'mharoonabid@example.com',
              displayName: 'Muhammad Haroon Abid',
              role: 'student',
              weeklyBudget: 2000,
            },
          },
        });
      }
      if (String(url).startsWith('/api/me/summary')) {
        return mockJsonResponse({ ok: true, data: sampleSummary });
      }
      if (String(url).startsWith('/api/meals')) {
        return mockJsonResponse({ ok: true, data: { items: [], total: 0, allTotal: 0 } });
      }
      return mockJsonResponse({ ok: true, data: {} });
    });

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/your weekly plan is empty/i)).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: /my plan/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /meal ideas/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^admin$/i })).not.toBeInTheDocument();
  });

  it('shows Admin navigation tab, switches to Weekly Grid, Meal Ideas, and Admin Overview', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      const s = String(url);
      if (s.startsWith('/api/auth/me')) {
        return mockJsonResponse({
          ok: true,
          data: {
            user: {
              id: 'a1',
              email: 'admin@example.com',
              displayName: 'Hostel Admin',
              role: 'admin',
              weeklyBudget: 2000,
            },
          },
        });
      }
      if (s.startsWith('/api/ideas')) {
        return mockJsonResponse({
          ok: true,
          data: {
            items: [
              {
                id: 'i1',
                name: 'Roasted chana',
                type: 'Snack',
                cost: 40,
                calories: 180,
                prep: 0,
                tags: ['budget'],
                notes: 'Crisp hostel snack',
                status: 'approved',
                reviewNote: '',
                timesPlanned: 9,
                author: { id: 'a1', displayName: 'Hostel Admin' },
                can: { edit: true, delete: true, review: true, plan: true },
              },
            ],
            total: 1,
            page: 1,
            pages: 1,
            tags: ['budget'],
          },
        });
      }
      if (s.startsWith('/api/admin/overview')) {
        return mockJsonResponse({
          ok: true,
          data: {
            totals: { users: 3, meals: 13, ideas: { pending: 1, approved: 10, rejected: 0 }, overBudgetUsers: 1 },
            users: [
              {
                id: 'u2',
                email: 'mhbutt@example.com',
                displayName: 'MH Butt',
                role: 'student',
                weeklyBudget: 500,
                meals: 3,
                planned: 650,
                remaining: -150,
                pctUsed: 130,
                overBudget: true,
              },
            ],
          },
        });
      }
      if (s.startsWith('/api/me/summary')) {
        return mockJsonResponse({ ok: true, data: sampleSummary });
      }
      if (s.startsWith('/api/meals')) {
        return mockJsonResponse({
          ok: true,
          data: {
            items: [
              { id: 'm1', name: 'Anda paratha & chai', day: 'Monday', type: 'Breakfast', cost: 120, calories: 450, prep: 10 },
            ],
            total: 1,
            allTotal: 1,
          },
        });
      }
      return mockJsonResponse({ ok: true, data: {} });
    });

    const user = userEvent.setup();
    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^admin$/i })).toBeInTheDocument();
    });

    expect(await screen.findByText('Anda paratha & chai')).toBeInTheDocument();
    expect(await screen.findByLabelText(/1 pending review/i)).toBeInTheDocument();

    // Toggle to Weekly Grid view
    await user.click(screen.getByRole('button', { name: /weekly grid/i }));
    expect(screen.getByRole('table')).toBeInTheDocument();

    // Navigate to Community Meal Ideas
    await user.click(screen.getByRole('button', { name: /meal ideas/i }));
    await waitFor(() => {
      expect(screen.getByText('Roasted chana')).toBeInTheDocument();
    });

    // Navigate to Admin Overview
    await user.click(screen.getByRole('button', { name: /^admin$/i }));
    await waitFor(() => {
      expect(screen.getByText('mhbutt@example.com')).toBeInTheDocument();
    });
  });
});
