import React from 'react';
import { ModalPresence } from '../components/ModalPresence';
import {
  CompanionActionTile,
  CompanionChatSheet,
  CompanionStageOne,
  ConversationMessage,
  useVoiceSession,
  VoiceModalProps,
  VoicePhase
} from './companion';

export type { ConversationMessage, VoiceModalProps, VoicePhase };

export const VoiceModal: React.FC<VoiceModalProps> = (props) => {
  const session = useVoiceSession(props);

  const stage = props.open ? session.currentStage : 0;
  const tile = session.tileMessage;
  const tileActions = (tile?.actions || []).filter((a) => !a.undone);
  const tileLogId = tile?.logId;

  return (
    <>
      {stage === 1 && tile && tileActions.length > 0 && (
        <CompanionActionTile
          key={tile.id}
          actions={tileActions}
          canUndo={Boolean(tileLogId && props.onUndoAiAction)}
          onUndo={() => {
            if (!tileLogId) return;
            // Zuletzt Ausgeführtes zuerst zurücknehmen
            [...tileActions]
              .reverse()
              .forEach((a) => session.handleUndoAction(tile.id, tileLogId, a.actionId));
            session.dismissTile();
          }}
          onOpen={
            props.onJumpToAction
              ? () => {
                  props.onJumpToAction?.(tileActions[0]);
                  session.updateStage(0);
                }
              : undefined
          }
          onConfirm={
            tileLogId && props.onConfirmAiAction
              ? () => {
                  tileActions
                    .filter((a) => a.confirmationPending)
                    .forEach((a) => session.handleConfirmAction(tile.id, tileLogId, a.actionId));
                  session.dismissTile();
                }
              : undefined
          }
          onDismiss={session.dismissTile}
        />
      )}
      <ModalPresence open={stage === 1}>
        <CompanionStageOne
          resolvedProjectId={session.resolvedProjectId}
          userApiKey={props.userApiKey}
          offlineAudioBufferEnabled={props.offlineAudioBufferEnabled !== false}
          effectiveOfflineMemos={session.effectiveOfflineMemos}
          onSaveOfflineMemos={session.handleSaveOfflineMemos}
          projectColor={session.projectColor}
          progressPercent={session.progressPercent}
          hasSpokenText={session.hasSpokenText}
          transcript={session.transcript}
          attachment={session.attachment}
          isListening={session.isListening}
          isProcessing={session.isProcessing}
          isSpeaking={session.isSpeaking}
          isCooldown={session.isCooldown}
          organicMotion={Boolean(session.prefs.organicMotion)}
          thinkingDepth={session.thinkingDepth}
          listenLockEnabled={session.listenLockEnabled}
          ttsActive={session.ttsActive}
          showSlowThinkingNotice={session.showSlowThinkingNotice}
          wakeLockActive={session.wakeLockActive}
          shareIntakeNotice={session.shareIntakeNotice}
          voiceStatusNotice={session.voiceStatusNotice}
          lastAssistantMsg={session.lastAssistantMsg}
          onUpdateStage={session.updateStage}
          onStage1HexAction={session.handleStage1HexAction}
          onSelectThinkingDepth={session.handleSelectThinkingDepth}
          onToggleListenLock={session.handleToggleListenLock}
          onToggleTts={session.handleToggleTts}
          onOpenQuickFan={props.onOpenQuickFan}
          onFileUpload={session.handleFileUpload}
          onClearAttachment={session.clearAttachment}
          onTranscriptChange={session.handleTranscriptChange}
          onSubmitTranscript={session.handleSubmitTranscript}
          onTouchStartY={session.handleStage1TouchStart}
          onTouchEndY={session.handleStage1TouchEnd}
        />
      </ModalPresence>
      <ModalPresence open={stage === 2}>
        <CompanionChatSheet
          activeProjects={session.activeProjects}
          resolvedProjectId={session.resolvedProjectId}
          userApiKey={props.userApiKey}
          offlineAudioBufferEnabled={props.offlineAudioBufferEnabled !== false}
          effectiveOfflineMemos={session.effectiveOfflineMemos}
          onSaveOfflineMemos={session.handleSaveOfflineMemos}
          messages={session.messages}
          transcript={session.transcript}
          attachment={session.attachment}
          hasSpokenText={session.hasSpokenText}
          isListening={session.isListening}
          isProcessing={session.isProcessing}
          isSpeaking={session.isSpeaking}
          isDistilling={session.isDistilling}
          showSlowThinkingNotice={session.showSlowThinkingNotice}
          wakeLockActive={session.wakeLockActive}
          thinkingDepth={session.thinkingDepth}
          listenLockEnabled={session.listenLockEnabled}
          ttsActive={session.ttsActive}
          upscaleNotice={session.upscaleNotice}
          shareIntakeNotice={session.shareIntakeNotice}
          voiceStatusNotice={session.voiceStatusNotice}
          speechNotice={session.speechNotice}
          quickCommands={session.prefs.quickCommands}
          organicMotion={Boolean(session.prefs.organicMotion)}
          messageToolsEnabled={session.messageToolsEnabled}
          quickChipsEnabled={session.quickChipsEnabled}
          projectColor={session.projectColor}
          progressPercent={session.progressPercent}
          scrollEndRef={session.scrollEndRef}
          onUpdateStage={session.updateStage}
          onHeaderTouchStart={session.handleHeaderTouchStart}
          onHeaderTouchEnd={session.handleHeaderTouchEnd}
          onSelectThinkingDepth={session.handleSelectThinkingDepth}
          onToggleListenLock={session.handleToggleListenLock}
          onToggleTts={session.handleToggleTts}
          onClearMessages={session.handleClearMessages}
          onSubmitTranscript={session.handleSubmitTranscript}
          onFileUpload={session.handleFileUpload}
          onClearAttachment={session.clearAttachment}
          onTranscriptChange={session.handleTranscriptChange}
          onManualMicToggle={session.handleManualMicToggle}
          onJumpToAction={props.onJumpToAction}
          onMoveAiAction={props.onMoveAiAction}
          onUndoAction={session.handleUndoAction}
          onConfirmAction={session.handleConfirmAction}
          hasUndoHandler={Boolean(props.onUndoAiAction)}
          onRetryMessage={session.handleRetryMessage}
          onParkAsNote={session.handleParkMessageAsNote}
          onSaveAsInfo={session.handleSaveMessageAsInfo}
          onSaveVisionReceipt={(msg) => void session.handleSaveVisionReceipt(msg)}
          onSaveVisionTask={session.handleSaveVisionTask}
          onSaveVisionCart={session.handleSaveVisionCart}
          onSaveVisionKnowledge={session.handleSaveVisionKnowledge}
          onSpeakMessage={session.speakAssistantMessage}
          onEditPrompt={session.loadPromptIntoComposer}
          onReprocessPrompt={(promptText, mode) =>
            session.reprocessPrompt(promptText, mode ? { mode } : undefined)
          }
          onExportChatTranscript={session.exportChatTranscript}
          onSaveChatAsKnowledge={session.saveChatAsProjectKnowledge}
          onDistillAndResetChat={session.distillAndResetChat}
        />
      </ModalPresence>
    </>
  );
};
