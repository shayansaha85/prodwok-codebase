import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MiniToolsView } from '@/components/tools/MiniToolsView';

describe('WorldClockTool UI', () => {
  it('switches between digital and analogue clock faces and grays out added timezones', async () => {
    const user = userEvent.setup();
    render(<MiniToolsView />);

    await user.click(screen.getByRole('button', { name: /world clock/i }));

    expect(screen.queryAllByLabelText('Analogue clock face')).toHaveLength(0);
    const select = screen.getByLabelText('Select timezone to add') as HTMLSelectElement;
    const kolkataOpt = Array.from(select.options).find((opt) => opt.value === 'Asia/Kolkata');
    const tokyoOpt = Array.from(select.options).find((opt) => opt.value === 'Asia/Tokyo');
    expect(kolkataOpt).toBeDefined();
    expect(tokyoOpt?.disabled).toBe(true);
    expect(tokyoOpt?.textContent).not.toContain('Added');

    await user.click(screen.getByRole('button', { name: 'Analogue' }));
    expect(screen.getAllByLabelText('Analogue clock face').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: 'Digital' }));
    expect(screen.queryAllByLabelText('Analogue clock face')).toHaveLength(0);
  });
});
