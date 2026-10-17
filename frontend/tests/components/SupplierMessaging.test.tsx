import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ChatWindow from '@/components/chat/ChatWindow';
import { appendMessage, chatReducer, createDirectConversation, fetchMessages, setActiveConversation } from '@/store/session3Slices';
import type { ChatMessage, Conversation } from '@/types/session3.types';
const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), emit: vi.fn(), deliver: vi.fn(), connected: true }));
vi.mock('@/lib/api', () => ({ default: mocks }));
vi.mock('@/lib/socket', () => ({ getSocket: () => ({ connected: mocks.connected, on: vi.fn(), off: vi.fn(), emit: mocks.emit, timeout: () => ({ emit: mocks.deliver }) }) }));
const conversations = [{ id: 11, title: 'Supplier A', participants: [] }, { id: 22, title: 'Supplier B', participants: [] }] as unknown as Conversation[];
function mount() {
  const store = configureStore({ reducer: { auth: () => ({ user: { id: 1 } }), chat: chatReducer } });
  store.dispatch(setActiveConversation(conversations[0]));
  render(<Provider store={store}><ChatWindow recipientId={null} /></Provider>);
  return store;
}
async function ready() { await screen.findByRole('button', { name: /^Supplier B/ }); await waitFor(() => expect(screen.queryByText('Loading messages…')).not.toBeInTheDocument()); }
beforeEach(() => {
  mocks.connected = true; mocks.get.mockReset(); mocks.post.mockReset(); mocks.emit.mockReset(); mocks.deliver.mockReset();
  Element.prototype.scrollIntoView = vi.fn();
  mocks.get.mockImplementation((url: string) => Promise.resolve({ data: { data: url === '/chat/conversations' ? conversations : [] } }));
  mocks.deliver.mockImplementation((_event, payload, callback) => callback(null, { ok: true, message: { id: 90, conversation_id: payload.conversationId, sender_id: 1, type: 'TEXT', body: payload.body, created_at: '2026-10-17T12:00:00Z' } }));
});

describe('acknowledged supplier messaging', () => {
  it('retains a draft when disconnected rather than silently clearing it', async () => {
    mocks.connected = false; mount(); await ready();
    fireEvent.change(screen.getByRole('textbox', { name: 'Message to supplier' }), { target: { value: 'Can you supply 20?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('disconnected');
    expect(screen.getByRole('textbox')).toHaveValue('Can you supply 20?');
    expect(mocks.deliver).not.toHaveBeenCalled();
  });
  it('keeps a pending message and blocks duplicate submissions until server acknowledgement', async () => {
    let acknowledge: (error: Error | null, response: { ok: boolean }) => void = () => undefined;
    mocks.deliver.mockImplementation((_event, _payload, callback) => { acknowledge = callback; });
    mount(); await ready(); fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Sourcing inquiry' } });
    const send = screen.getByRole('button', { name: 'Send' }); fireEvent.click(send); fireEvent.click(send);
    expect(screen.getByRole('textbox')).toHaveValue('Sourcing inquiry');
    expect(screen.getByRole('button', { name: 'Sending…' })).toBeDisabled();
    expect(mocks.deliver).toHaveBeenCalledTimes(1);
    await act(async () => acknowledge(null, { ok: true }));
    expect(screen.getByRole('textbox')).toHaveValue('');
  });
  it('does not clear newly edited text when an older message is acknowledged', async () => {
    let acknowledge: (error: Error | null, response: { ok: boolean }) => void = () => undefined;
    mocks.deliver.mockImplementation((_event, _payload, callback) => { acknowledge = callback; });
    mount(); await ready(); fireEvent.change(screen.getByRole('textbox'), { target: { value: 'First draft' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Next draft' } });
    await act(async () => acknowledge(null, { ok: true }));
    expect(screen.getByRole('textbox')).toHaveValue('Next draft');
  });
  it('reports an uncertain timeout without clearing or automatically resending', async () => {
    mocks.deliver.mockImplementation((_event, _payload, callback) => callback(new Error('timeout')));
    mount(); await ready(); fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Confirm price' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Check the conversation before retrying');
    expect(screen.getByRole('textbox')).toHaveValue('Confirm price');
    expect(mocks.deliver).toHaveBeenCalledTimes(1);
  });
  it('keeps rejected messages out of the visible conversation', async () => {
    mocks.deliver.mockImplementation((_event, _payload, callback) => callback(null, { ok: false }));
    mount(); await ready(); fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Unsaved inquiry' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('not accepted');
    expect(screen.queryByText('Unsaved inquiry')).not.toBeInTheDocument();
    expect(screen.getByRole('textbox')).toHaveValue('Unsaved inquiry');
  });
  it('keeps separate drafts and clears old visible messages when switching suppliers', async () => {
    const store = mount(); await ready();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Draft for A' } });
    act(() => { store.dispatch(appendMessage({ id: 40, conversation_id: 11, body: 'Message from A', created_at: '2026-10-17' } as ChatMessage)); });
    fireEvent.click(screen.getByRole('button', { name: /^Supplier B/ }));
    expect(screen.getByRole('textbox')).toHaveValue('');
    expect(screen.queryByText('Message from A')).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Draft for B' } });
    fireEvent.click(screen.getByRole('button', { name: /^Supplier A/ }));
    expect(screen.getByRole('textbox')).toHaveValue('Draft for A');
    await waitFor(() => expect(screen.queryByText('Loading messages…')).not.toBeInTheDocument());
  });
  it('retains the selected attachment after an upload failure', async () => {
    mocks.post.mockRejectedValue(new Error('Upload failed')); mount(); await ready();
    const input = screen.getByLabelText('Message attachment') as HTMLInputElement;
    const file = new File(['inquiry'], 'specification.pdf', { type: 'application/pdf' });
    fireEvent.change(input, { target: { files: [file] } });
    expect(await screen.findByRole('alert')).toHaveTextContent('Upload failed');
    expect(input.files?.[0].name).toBe('specification.pdf'); expect(mocks.deliver).not.toHaveBeenCalled();
    mocks.post.mockResolvedValue({ data: { data: { url: 'https://example.test/specification.pdf', name: file.name, size: file.size } } });
    fireEvent.click(screen.getByRole('button', { name: 'Retry attachment' }));
    await waitFor(() => expect(mocks.deliver).toHaveBeenCalledTimes(1));
  });
  it('does not label a conversation request failure as an empty inbox', async () => {
    mocks.get.mockRejectedValue(new Error('offline')); mount();
    await screen.findByRole('button', { name: 'Retry conversations' });
    expect(screen.queryByText('No conversations yet')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry messages' })).toBeInTheDocument();
  });
});

describe('message-history race protection', () => {
  it('clears the old supplier history when another direct conversation is opened', () => {
    let state = chatReducer(undefined, setActiveConversation(conversations[0]));
    state = chatReducer(state, appendMessage({ id: 90, conversation_id: 11, body: 'Private to supplier A' } as ChatMessage));
    state = chatReducer(state, createDirectConversation.fulfilled(conversations[1], 'direct', 22));
    expect(state.active?.id).toBe(22); expect(state.messages).toEqual([]);
  });
  it('ignores late history errors for a previously selected supplier', () => {
    const state = chatReducer(chatReducer(undefined, setActiveConversation(conversations[1])), fetchMessages.rejected(new Error('offline'), 'old-request', 11));
    expect(state.messagesError).toBeNull();
  });

  it('does not overwrite newly received messages with an older history response', () => {
    let state = chatReducer(undefined, setActiveConversation(conversations[0]));
    const message = { id: 90, conversation_id: 11, body: 'Arrived live' } as ChatMessage;
    state = chatReducer(state, appendMessage(message));
    state = chatReducer(state, fetchMessages.fulfilled({ conversationId: 11, messages: [] }, 'history', 11));
    expect(state.messages).toEqual([message]);
  });
});
