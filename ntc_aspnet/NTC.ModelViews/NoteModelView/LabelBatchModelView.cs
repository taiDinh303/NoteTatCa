namespace NTC.ModelViews.NoteModelView
{
    /// <summary>
    /// Apply one label to many of the caller's notes in a single request.
    /// "add" is the default, non-destructive direction; "remove" only deletes
    /// the link where it already exists and never touches other labels.
    /// </summary>
    public class LabelBatchModelView
    {
        public IReadOnlyList<Guid> NoteIds { get; set; } = Array.Empty<Guid>();
        public Guid TagId { get; set; }
        public bool Add { get; set; } = true;
    }
}
