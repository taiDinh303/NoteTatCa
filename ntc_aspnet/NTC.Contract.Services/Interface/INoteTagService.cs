namespace NTC.Contract.Services.Interface
{
    public interface INoteTagService
    {
        Task AddTagToNoteAsync(Guid noteId, Guid tagId);
        Task RemoveTagFromNoteAsync(Guid noteId, Guid tagId);

        Task RemoveTagFromAllNotesAsync(Guid tagId);

        Task RemoveAllTagsFromNoteAsync(Guid noteId);

        /// <summary>
        /// Apply one label to many of the caller's notes in a single transaction.
        /// "add" upserts the link (skipping notes that already have it or are at the
        /// 20-label cap); "remove" deletes the link where present. Returns the number
        /// of notes actually changed so the client can report an honest count.
        /// </summary>
        Task<int> ApplyLabelBatchAsync(IEnumerable<Guid> noteIds, Guid tagId, bool add);
    }
}
