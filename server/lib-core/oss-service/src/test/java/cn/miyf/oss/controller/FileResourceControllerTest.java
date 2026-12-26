package cn.miyf.oss.controller;

import cn.miyf.common.BusinessException;
import cn.miyf.common.ErrorCode;
import cn.miyf.oss.bean.entity.SysResourceIndexEntity;
import cn.miyf.oss.enums.FileAccessPermission;
import cn.miyf.oss.security.FileAccessSigner;
import cn.miyf.oss.service.FileResourceApplicationService;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.web.context.request.ServletWebRequest;

import java.io.ByteArrayInputStream;
import java.time.Instant;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * 验证文件条件读取的响应和鉴权顺序，确保缓存命中时不读取存储内容。
 */
class FileResourceControllerTest {

    private final FileResourceApplicationService service = mock(FileResourceApplicationService.class);
    private final FileAccessSigner signer = mock(FileAccessSigner.class);
    private final FileResourceController controller = new FileResourceController(service, signer);

    @Test
    void cacheMissReturnsContentAndEtag() {
        var meta = new SysResourceIndexEntity().setAccessPermission(FileAccessPermission.PUBLIC)
                .setMimeType("image/jpeg").setFileSize(1L);
        when(service.requireReadableMeta(1L, false)).thenReturn(meta);
        when(service.openIndexedFile(meta)).thenReturn(new ByteArrayInputStream(new byte[]{1}));

        var response = controller.read(1L, null, null, request("\"other\""));

        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertEquals("W/\"file-1\"", response.getHeaders().getETag());
        assertEquals(1L, response.getHeaders().getContentLength());
        verify(service).openIndexedFile(meta);
    }

    @Test
    void signedCacheHitSkipsStorageAndRemainsPrivate() {
        long expiry = Instant.now().plusSeconds(300).getEpochSecond();
        when(signer.verify(1L, expiry, "test-signature")).thenReturn(true);
        when(service.requireReadableMeta(1L, true)).thenReturn(new SysResourceIndexEntity()
                .setAccessPermission(FileAccessPermission.OWNER));

        var response = controller.read(1L, expiry, "test-signature", request("\"file-1\""));

        assertEquals(HttpStatus.NOT_MODIFIED, response.getStatusCode());
        assertTrue(response.getHeaders().getCacheControl().contains("private"));
        assertNull(response.getBody());
        verify(service, never()).openIndexedFile(any());
    }

    @Test
    void matchingEtagDoesNotBypassAccessCheck() {
        var denied = new BusinessException(ErrorCode.FORBIDDEN, "无权访问该文件");
        when(service.requireReadableMeta(1L, false)).thenThrow(denied);

        assertEquals(denied, assertThrows(BusinessException.class,
                () -> controller.read(1L, null, null, request("W/\"file-1\""))));
        verify(service, never()).openIndexedFile(any());
    }

    private static ServletWebRequest request(String etag) {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/r/1");
        request.addHeader(HttpHeaders.IF_NONE_MATCH, etag);
        return new ServletWebRequest(request, new MockHttpServletResponse());
    }
}
