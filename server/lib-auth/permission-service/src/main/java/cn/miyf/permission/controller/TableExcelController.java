package cn.miyf.permission.controller;

import cn.miyf.auth.security.RequirePermission;
import cn.miyf.common.BusinessException;
import cn.miyf.common.ErrorCode;
import cn.miyf.common.query.ExcelDownload;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;
import java.util.List;

/** 为已在前端完整加载的字典、权限和目录等小表提供纯文本转表格服务，不执行数据查询。 */
@RestController
public class TableExcelController {
    private static final int MAX_BYTES = 4 * 1024 * 1024;
    private static final ObjectMapper JSON = new ObjectMapper();

    /** 小表按当前界面筛选、排序和勾选结果转换。大表走业务游标接口，禁止通过此入口上传无限数据。 */
    @PostMapping(value = "/admin/table/excel", consumes = "application/json")
    @RequirePermission({"sys:app:list", "sys:job:list", "sys:dict:list", "iam:permission:list",
            "iam:perm-group:list", "kitchen:admin:ingredient:manage"})
    public void convert(HttpServletRequest request, HttpServletResponse response) throws IOException {
        byte[] bytes = request.getInputStream().readNBytes(MAX_BYTES + 1);
        if (bytes.length > MAX_BYTES) throw new BusinessException(ErrorCode.BAD_REQUEST, "请缩小导出范围");
        List<List<String>> rows;
        try {
            rows = JSON.readValue(bytes, new TypeReference<>() {});
        } catch (IOException invalid) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "表格内容格式错误");
        }
        if (rows == null || rows.isEmpty() || rows.size() > 10001 || rows.getFirst() == null
                || rows.getFirst().isEmpty() || rows.getFirst().size() > 32
                || rows.stream().anyMatch(row -> row == null || row.size() != rows.getFirst().size()
                || row.stream().anyMatch(value -> value == null || value.length() > 32767))) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "无效的表格数据或超出小表导出限制");
        }
        ExcelDownload.write(response, "列表", rows.getFirst(), rows.subList(1, rows.size()), row -> row);
    }
}
