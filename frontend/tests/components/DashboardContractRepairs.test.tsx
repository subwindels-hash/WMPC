import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import FeatureManagementCenter from '@/components/featureManagement/FeatureManagementCenter';
import AiModelManager from '@/components/aiModel/AiModelManager';
import DocumentManager from '@/components/documents/DocumentManager';
import B2BAccountManager from '@/components/b2b/B2BAccountManager';
import EnterpriseIamManager from '@/components/iam/EnterpriseIamManager';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: api }));
vi.mock('react-redux', () => ({
  useSelector: (selector: (state: unknown) => unknown) => selector({ auth: { user: { id: 5 } } }),
}));

function response(data: unknown) {
  return { data: { data } };
}

beforeEach(() => {
  api.get.mockReset();
  api.post.mockReset();
});

describe('dashboard API contract repairs', () => {
  it('loads admin feature flags and creates a camel-case rollout payload', async () => {
    api.get.mockImplementation(() => Promise.resolve(response([])));
    api.post.mockResolvedValue(response({ id: 1, key: 'checkout_v2', label: 'checkout_v2', enabled: true, rollout_percentage: 100 }));
    const user = userEvent.setup();
    render(<FeatureManagementCenter />);

    await screen.findByText('No feature flags have been configured yet.');
    await user.type(screen.getByLabelText('Feature flag key'), 'checkout_v2');
    await user.click(screen.getByRole('button', { name: 'Add Flag' }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/feature-flags/admin', {
      key: 'checkout_v2', label: 'checkout_v2', enabled: true, rolloutPercentage: 100,
    }));
    expect(api.get).toHaveBeenCalledWith('/feature-flags/admin');
    expect(api.get).toHaveBeenCalledWith('/feature-management/kill-switches');
    expect(await screen.findByRole('status')).toHaveTextContent('checkout_v2');
  });

  it('registers an AI model through the enterprise contract without a synthetic fallback', async () => {
    api.get.mockResolvedValue(response([]));
    api.post.mockResolvedValue(response({ id: 7, name: 'audit-llm', model_type: 'llm', provider: 'local', version: '1.0.0', status: 'DRAFT' }));
    const user = userEvent.setup();
    render(<AiModelManager />);

    await screen.findByText('No AI models have been registered yet.');
    await user.type(screen.getByLabelText('Model name'), 'audit-llm');
    await user.selectOptions(screen.getByLabelText('Model provider'), 'local');
    await user.click(screen.getByRole('button', { name: 'Register Model' }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/enterprise/ai-models', {
      name: 'audit-llm', modelType: 'llm', provider: 'local', version: '1.0.0',
    }));
    expect(api.get).toHaveBeenCalledWith('/enterprise/ai-models');
    expect(await screen.findByRole('status')).toHaveTextContent('audit-llm');
  });

  it('supplies the required document URL and enterprise field names', async () => {
    api.get.mockResolvedValue(response([]));
    api.post.mockResolvedValue(response({ id: 9, name: 'Vendor agreement', doc_type: 'contract', file_url: 'https://example.com/agreement.pdf', version: 1, access_level: 'internal', mime_type: 'application/pdf', file_size: null }));
    const user = userEvent.setup();
    render(<DocumentManager />);

    await screen.findByText('No managed documents have been added yet.');
    await user.type(screen.getByLabelText('Document name'), 'Vendor agreement');
    await user.type(screen.getByLabelText('Document file URL'), 'https://example.com/agreement.pdf');
    await user.click(screen.getByRole('button', { name: 'Add Document' }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/enterprise/documents', {
      name: 'Vendor agreement', docType: 'contract', fileUrl: 'https://example.com/agreement.pdf', accessLevel: 'internal', mimeType: 'application/pdf',
    }));
    expect(api.get).toHaveBeenCalledWith('/enterprise/documents');
    expect(await screen.findByRole('status')).toHaveTextContent('Vendor agreement');
  });

  it('creates real B2B account and team records with the supported payloads', async () => {
    api.get.mockImplementation((url: string) => Promise.resolve(response([])));
    api.post.mockImplementation((url: string) => Promise.resolve(url === '/b2b/accounts'
      ? response({ id: 11, company_name: 'Audit Ltd', contact_email: 'buyer@example.com', payment_terms: 'NET_30', credit_limit: '5000000', status: 'PENDING' })
      : response({ id: 21, account_id: 11, name: 'Procurement', members: [] })));
    const user = userEvent.setup();
    render(<B2BAccountManager />);

    await screen.findByText('No B2B accounts have been created yet.');
    await user.type(screen.getByLabelText('Company name'), 'Audit Ltd');
    await user.type(screen.getByLabelText('B2B contact email'), 'buyer@example.com');
    await user.click(screen.getByRole('button', { name: 'Create B2B Account' }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/b2b/accounts', {
      companyName: 'Audit Ltd', contactEmail: 'buyer@example.com', paymentTerms: 'NET_30', creditLimit: 5000000,
    }));

    await user.type(screen.getByLabelText('Team name'), 'Procurement');
    await user.click(screen.getByRole('button', { name: 'Create Team' }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/b2b/teams', {
      accountId: 11, name: 'Procurement', members: [],
    }));
    expect(api.get).toHaveBeenCalledWith('/b2b/teams');
    expect(await screen.findByText(/Team: Procurement/)).toBeInTheDocument();
  });

  it('requests a real sixty-minute elevation for the authenticated user', async () => {
    api.get.mockResolvedValue(response([]));
    api.post.mockResolvedValue(response({ id: 31, user_id: 5, requested_role: 'SUPER_ADMIN', status: 'PENDING' }));
    const user = userEvent.setup();
    render(<EnterpriseIamManager />);

    await user.type(screen.getByLabelText('Elevation justification'), 'Incident audit');
    await user.click(screen.getByRole('button', { name: 'Request JIT Elevation' }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/enterprise/elevations', expect.objectContaining({
      userId: 5,
      requestedRole: 'SUPER_ADMIN',
      reason: 'Incident audit',
    })));
    const payload = api.post.mock.calls[0][1] as { expiresAt: string };
    expect(Date.parse(payload.expiresAt)).toBeGreaterThan(Date.now() + 59 * 60 * 1000);
    expect(api.get).toHaveBeenCalledWith('/enterprise/iam/abac-policies');
    expect(await screen.findByRole('status')).toHaveTextContent('request #31');
  });
});
