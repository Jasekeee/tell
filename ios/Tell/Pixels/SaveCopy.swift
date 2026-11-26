// Saves the cleaned copy into the user's photo library (add-only permission). Local only.
// The JPEG comes from Hide.jpegWithoutMetadata, and no location is attached to the new asset.
import Foundation
import Photos

nonisolated enum SaveCopy {
    struct Denied: LocalizedError { var errorDescription: String? { "Tell isn’t allowed to add photos. Allow it in Settings → Privacy & Security → Photos → Tell." } }

    static func toPhotos(_ jpeg: Data) async throws {
        let status = await PHPhotoLibrary.requestAuthorization(for: .addOnly)
        guard status == .authorized || status == .limited else { throw Denied() }
        try await PHPhotoLibrary.shared().performChanges {
            let req = PHAssetCreationRequest.forAsset()
            let opts = PHAssetResourceCreationOptions()
            opts.originalFilename = "tell-cleaned.jpg"
            req.addResource(with: .photo, data: jpeg, options: opts)
            req.location = nil
        }
    }
}
