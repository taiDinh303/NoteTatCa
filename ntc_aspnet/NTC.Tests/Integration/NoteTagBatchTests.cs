using System.Net;
using System.Net.Http.Json;
using NTC.Tests.Infrastructure;

namespace NTC.Tests.Integration;

public sealed class NoteTagBatchTests
{
    // The batch endpoint returns BaseResponse<int>; ApiFactory.Data unwraps the
    // "data" JsonElement and asserts the HTTP call itself succeeded.
    private static async Task<int> Batch(HttpResponseMessage response) =>
        (await ApiFactory.Data(response)).GetInt32();

    // Concrete request body (matches LabelBatchModelView) so the JSON
    // extension has no generic type to infer.
    private sealed class BatchRequest
    {
        public IReadOnlyList<Guid> noteIds { get; set; } = Array.Empty<Guid>();
        public Guid tagId { get; set; }
        public bool add { get; set; } = true;
    }

    [Fact]
    public async Task Batch_add_is_one_request_idempotent_and_capped_at_twenty_labels()
    {
        using var f = new ApiFactory();
        await f.InitializeAsync();
        var (c, _) = await f.LoginAsync();
        using var client = c;

        var tag = await ApiFactory.Data(await client.PostAsJsonAsync("/api/v1/tags", new { name = "Batch" }));
        var tagId = tag.GetProperty("id").GetGuid();
        var ids = new List<Guid>();
        for (var i = 0; i < 3; i++)
            ids.Add((await ApiFactory.Note(client, $"batch note {i}")).GetProperty("id").GetGuid());

        // One request applies the label to all three notes.
        var addResponse = await client.PostAsJsonAsync("/api/v1/notes/labels", new BatchRequest { noteIds = ids, tagId = tagId, add = true });
        Assert.Equal(3, await Batch(addResponse));

        // Every note now carries the label.
        foreach (var id in ids)
            Assert.Contains((await ApiFactory.Data(await client.GetAsync($"/api/v1/notes/{id}"))).GetProperty("tags").EnumerateArray(),
                t => t.GetProperty("id").GetGuid() == tagId);

        // Re-applying is idempotent: nothing new to change.
        var againResponse = await client.PostAsJsonAsync("/api/v1/notes/labels", new BatchRequest { noteIds = ids, tagId = tagId, add = true });
        Assert.Equal(0, await Batch(againResponse));

        // Notes that are already at the 20-label cap are skipped, not errored.
        var capped = await ApiFactory.Note(client, "capped");
        var cappedId = capped.GetProperty("id").GetGuid();
        for (var i = 0; i < 20; i++)
        {
            var extra = await ApiFactory.Data(await client.PostAsJsonAsync("/api/v1/tags", new { name = $"cap {i}" }));
            await ApiFactory.Data(await client.PutAsJsonAsync<object?>($"/api/v1/notes/{cappedId}/tags/{extra.GetProperty("id").GetGuid()}", null));
        }
        var cappedResponse = await client.PostAsJsonAsync("/api/v1/notes/labels", new BatchRequest { noteIds = new[] { cappedId }, tagId = tagId, add = true });
        Assert.Equal(0, await Batch(cappedResponse));
        Assert.Equal(20, (await ApiFactory.Data(await client.GetAsync($"/api/v1/notes/{cappedId}"))).GetProperty("tags").EnumerateArray().Count());
    }

    [Fact]
    public async Task Batch_remove_only_deletes_present_links_and_keeps_other_labels()
    {
        using var f = new ApiFactory();
        await f.InitializeAsync();
        var (c, _) = await f.LoginAsync();
        using var client = c;

        var keep = await ApiFactory.Data(await client.PostAsJsonAsync("/api/v1/tags", new { name = "Keep" }));
        var drop = await ApiFactory.Data(await client.PostAsJsonAsync("/api/v1/tags", new { name = "Drop" }));
        var keepId = keep.GetProperty("id").GetGuid();
        var dropId = drop.GetProperty("id").GetGuid();

        var note = await ApiFactory.Note(client, "two labels");
        var noteId = note.GetProperty("id").GetGuid();
        await ApiFactory.Data(await client.PutAsJsonAsync<object?>($"/api/v1/notes/{noteId}/tags/{keepId}", null));
        await ApiFactory.Data(await client.PutAsJsonAsync<object?>($"/api/v1/notes/{noteId}/tags/{dropId}", null));

        // Remove only "Drop" across the note: "Keep" must survive.
        var removeResponse = await client.PostAsJsonAsync("/api/v1/notes/labels", new BatchRequest { noteIds = new[] { noteId }, tagId = dropId, add = false });
        Assert.Equal(1, await Batch(removeResponse));
        var tags = (await ApiFactory.Data(await client.GetAsync($"/api/v1/notes/{noteId}"))).GetProperty("tags");
        Assert.Contains(tags.EnumerateArray(), t => t.GetProperty("id").GetGuid() == keepId);
        Assert.DoesNotContain(tags.EnumerateArray(), t => t.GetProperty("id").GetGuid() == dropId);

        // Removing an absent label changes nothing.
        var absentResponse = await client.PostAsJsonAsync("/api/v1/notes/labels", new BatchRequest { noteIds = new[] { noteId }, tagId = dropId, add = false });
        Assert.Equal(0, await Batch(absentResponse));
    }

    [Fact]
    public async Task Batch_label_is_owner_scoped_and_ignores_trashed_or_foreign_notes()
    {
        using var f = new ApiFactory();
        await f.InitializeAsync();
        var (a, _) = await f.LoginAsync();
        var (b, _) = await f.LoginAsync("b@example.test");
        using var owner = a;
        using var other = b;

        var tag = await ApiFactory.Data(await owner.PostAsJsonAsync("/api/v1/tags", new { name = "Mine" }));
        var tagId = tag.GetProperty("id").GetGuid();
        var mine = await ApiFactory.Note(owner, "mine");
        var mineId = mine.GetProperty("id").GetGuid();

        // A note that owner trashed is not re-labelled.
        await ApiFactory.Data(await owner.PostAsJsonAsync<object?>($"/api/v1/notes/{mineId}/trash", null));
        var trashedResponse = await owner.PostAsJsonAsync("/api/v1/notes/labels", new BatchRequest { noteIds = new[] { mineId }, tagId = tagId, add = true });
        Assert.Equal(0, await Batch(trashedResponse));

        // Another user's label cannot be applied to another user's notes (the
        // tag lookup is owner-scoped), so cross-owner use is a 404, not a leak.
        var bNote = await ApiFactory.Note(other, "b note");
        var bNoteId = bNote.GetProperty("id").GetGuid();
        var crossOwner = await other.PostAsJsonAsync("/api/v1/notes/labels", new BatchRequest { noteIds = new[] { bNoteId }, tagId = tagId, add = true });
        Assert.Equal(HttpStatusCode.NotFound, crossOwner.StatusCode);

        // Unknown note ids are ignored, not errored.
        var unknownResponse = await owner.PostAsJsonAsync("/api/v1/notes/labels", new BatchRequest { noteIds = new[] { Guid.NewGuid() }, tagId = tagId, add = true });
        Assert.Equal(0, await Batch(unknownResponse));
        // An empty request is rejected up front.
        var emptyResponse = await owner.PostAsJsonAsync("/api/v1/notes/labels", new BatchRequest { noteIds = new List<Guid>(), tagId = tagId, add = true });
        Assert.Equal(HttpStatusCode.BadRequest, emptyResponse.StatusCode);
    }
}
